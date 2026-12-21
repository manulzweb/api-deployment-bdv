/**
 * Keeps the IES schemas migrated: runs scripts/migrate-tenants.ts now and then
 * every TENANT_WATCH_INTERVAL_SECONDS, so an IES registered through the API can
 * receive beneficiaries a few seconds later without restarting anything.
 *
 *   node scripts/watch-tenants.ts
 *
 * ADR-004: the API stores schema_name and never runs DDL; this job, with its
 * own database role, creates the schema. A pass with nothing pending only
 * reads public.ies and each _prisma_migrations table. A failed pass is logged
 * and the next one retries; SIGTERM stops the loop after the current pass.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const DEFAULT_INTERVAL_SECONDS = 10;
const MS_PER_SECOND = 1000;
const MIGRATE_SCRIPT = 'scripts/migrate-tenants.ts';

const run = promisify(execFile);
const intervalSeconds = readIntervalSeconds(
  process.env['TENANT_WATCH_INTERVAL_SECONDS'],
);
let stopping = false;
let wakeUp: (() => void) | undefined;

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    stopping = true;
    wakeUp?.();
  });
}

console.log(`Watching IES schemas every ${intervalSeconds}s.`);
while (!stopping) {
  await migrateOnce();
  await sleep(intervalSeconds * MS_PER_SECOND);
}
console.log('Tenant watcher stopped.');

/**
 * One pass of migrate-tenants; prints only when it migrated or failed. It has
 * no timeout and SIGTERM waits for it: killing `prisma migrate deploy` midway
 * leaves the migration marked as failed (P3009) until someone resolves it.
 */
async function migrateOnce(): Promise<void> {
  try {
    const { stdout } = await run(process.execPath, [MIGRATE_SCRIPT], {
      env: process.env,
    });
    const summary = stdout.trim().split('\n').at(-1) ?? '';
    if (!summary.endsWith('; 0 migrated.')) console.log(stdout.trim());
  } catch (error) {
    // Swallowed on purpose: the watcher must outlive one failed pass.
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`Tenant migration failed, retrying later: ${detail}`);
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
