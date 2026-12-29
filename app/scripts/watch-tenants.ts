/**
 * Keeps the IES schemas migrated: runs scripts/migrate-tenants.ts on start, as
 * soon as PostgreSQL announces a new IES (NOTIFY bdv_ies_schema) and every
 * TENANT_WATCH_INTERVAL_SECONDS in case a notice was lost, so an IES registered
 * through the API can receive beneficiaries without restarting anything.
 *
 *   node scripts/watch-tenants.ts
 *
 * ADR-004: the API stores schema_name and never runs DDL; this job, with its
 * own database role, creates the schema. A pass with nothing pending only
 * reads the views and each _prisma_migrations table. A failed pass is logged
 * and the next one retries; SIGTERM stops the loop after the current pass.
 */
import { config } from 'dotenv';
import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';

config({ path: ['.env', '../.env'], quiet: true });

const DEFAULT_INTERVAL_SECONDS = 60;
const CHANNEL = 'bdv_ies_schema';
const CONNECT_TIMEOUT_MS = 10_000;
/** Touched after each pass that succeeds; the container healthcheck reads it. */
const HEARTBEAT = join(tmpdir(), 'bdv-tenant-migrator.ok');
const MS_PER_SECOND = 1000;
// Beside this file, whatever the working directory is.
const MIGRATE_SCRIPT = fileURLToPath(
  new URL('./migrate-tenants.ts', import.meta.url),
);

const run = promisify(execFile);
const intervalSeconds = readIntervalSeconds(
  process.env['TENANT_WATCH_INTERVAL_SECONDS'],
);
let stopping = false;
let wakeUp: (() => void) | undefined;
/** A notice arrived since the last pass started. */
let requested = false;
/** Connections lost in a row: a database that keeps dropping must not spin. */
let drops = 0;
let listener: pg.Client | undefined;

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    stopping = true;
    wakeUp?.();
  });
}

log('info', `Watching IES schemas every ${intervalSeconds}s.`);
while (!stopping) {
  // Listens before the pass, so an IES registered during it is not missed.
  await listen();
  requested = false;
  const dropsBefore = drops;
  await migrateOnce();
  if (stopping) break;
  const intervalMs = intervalSeconds * MS_PER_SECOND;
  if (!requested) await sleep(intervalMs);
  // Only a connection that lasted a whole pass and wait starts over.
  if (drops === dropsBefore) drops = 0;
  else if (!stopping) {
    await sleep(Math.min(MS_PER_SECOND * 2 ** (drops - 1), intervalMs));
  }
}
await listener?.end();
log('info', 'Tenant watcher stopped.');

/** Keeps one connection listening; without it the interval still applies. */
async function listen(): Promise<void> {
  if (listener) return;
  const client = new pg.Client({
    connectionString: process.env['DATABASE_URL'],
    // A silent or unreachable database must not freeze the loop.
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    keepAlive: true,
  });
  client.on('notification', () => {
    requested = true;
    wakeUp?.();
  });
  client.on('error', (error) => {
    log('warn', `Stopped listening: ${error.message}`);
    if (listener !== client) return;
    listener = undefined;
    drops += 1;
    // Listens again now: waiting the interval would leave notices unheard.
    requested = true;
    wakeUp?.();
  });
  try {
    await client.connect();
    await client.query(`LISTEN ${CHANNEL}`);
    listener = client;
  } catch (error) {
    // The next pass tries again; this client is not reused.
    void client.end().catch((endError: unknown) => {
      log('warn', `Could not close the listener: ${String(endError)}`);
    });
    log('warn', `Cannot listen for new IES: ${String(error)}`);
  }
}

/**
 * One pass of migrate-tenants; prints only when it migrated or failed. It has
 * no timeout and SIGTERM waits for it: killing `prisma migrate deploy` midway
 * leaves the migration marked as failed (P3009) until someone resolves it.
 */
async function migrateOnce(): Promise<void> {
  try {
    const pass = run(process.execPath, [MIGRATE_SCRIPT], { env: process.env });
    // Warnings show while the pass runs, such as waiting for another migrator.
    pass.child.stderr?.on('data', (chunk) => process.stderr.write(chunk));
    const { stdout } = await pass;
    const summary = stdout.trim().split('\n').at(-1) ?? '';
    if (!summary.includes('; 0 migrated.')) console.log(stdout.trim());
    await writeFile(HEARTBEAT, new Date().toISOString());
  } catch (error) {
    // Swallowed on purpose: the watcher must outlive one failed pass.
    const detail = error instanceof Error ? error.message : String(error);
    log('error', 'Tenant migration failed, retrying later.', { detail });
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    wakeUp = () => {
      clearTimeout(timer);
      resolve();
    };
  });
}

function log(
  level: 'info' | 'warn' | 'error',
  message: string,
  details: Record<string, unknown> = {},
): void {
  const line = JSON.stringify({ level, message, ...details });
  if (level === 'info') console.log(line);
  else console.error(line);
}

function readIntervalSeconds(raw: string | undefined): number {
  if (raw === undefined || raw === '') return DEFAULT_INTERVAL_SECONDS;
  const seconds = Number(raw);
  if (!Number.isInteger(seconds) || seconds < 1) {
    throw new Error(
      `TENANT_WATCH_INTERVAL_SECONDS must be a positive integer: ${raw}`,
    );
  }
  return seconds;
}
