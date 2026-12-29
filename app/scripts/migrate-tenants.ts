/**
 * Creates or migrates the Postgres schema of every IES (prisma/tenant).
 *
 *   node scripts/migrate-tenants.ts                   # every IES in public.ies
 *   node scripts/migrate-tenants.ts ies_demo_active   # only that schema
 *
 * Run it after `npm run db:migrate` (public) and every time an IES is created
 * or a tenant migration is added. `prisma migrate deploy` creates the schema
 * when it does not exist.
 *
 * Postgres refuses to drop or retype a column that a view reads, so an IES with
 * pending migrations is first marked as unavailable and left out of the
 * consolidated views public.v_*. The ones that migrate come back at the end; one
 * that fails stays out, and the views keep serving the others. With nothing
 * pending and the views complete, the script changes nothing.
 *
 * Only one run works at a time: the watcher of the image that is still up does
 * not know the migrations of a deploy, and would put back in the views an IES
 * that is being migrated.
 */
import { config } from 'dotenv';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import pg from 'pg';

// docker compose reads .env at the repository root; an app/.env, if any, wins.
config({ path: ['.env', '../.env'], quiet: true });

const SCHEMA_NAME = /^ies_[a-z0-9_]{2,40}$/;
// Relative to the working directory, like prisma.tenant.config.ts.
const MIGRATIONS_DIR = 'prisma/tenant/migrations';
const LOCK_TIMEOUT = '3s';
const TURN_LOCK = 'bdv:migrate-tenants';
const TURN_RETRY_MS = 500;
const prismaCli = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required.');
}
const onlySchema = process.argv[2];
if (onlySchema !== undefined && !SCHEMA_NAME.test(onlySchema)) {
  throw new Error(`Invalid schema name: ${onlySchema}`);
}

const pool = new pg.Pool({ connectionString: databaseUrl });
try {
  const turn = await takeTurn(pool);
  try {
    await migrateTenants(pool);
  } finally {
    // Closing the session releases the lock.
    turn.release(true);
  }
} finally {
  await pool.end();
}

/**
 * Waits for the other runs. It asks again and again instead of blocking: a
 * statement waiting for the lock would also hold back a
 * `CREATE INDEX CONCURRENTLY` of the run that has it.
 */
async function takeTurn(db: pg.Pool): Promise<pg.PoolClient> {
  const client = await db.connect();
  // Idle while the migrations run: a lost connection must not end the process.
  client.on('error', (error) => {
    console.error(`Migration lock connection lost: ${error.message}`);
  });
  for (;;) {
    const { rows } = await client.query<{ taken: boolean }>(
      'SELECT pg_try_advisory_lock(hashtext($1)) AS taken',
      [TURN_LOCK],
    );
    if (rows[0]?.taken) return client;
    await new Promise((resolve) => setTimeout(resolve, TURN_RETRY_MS));
  }
}

async function migrateTenants(db: pg.Pool): Promise<void> {
  const { rows } = await db.query<{ schema_name: string }>(
    `SELECT schema_name FROM public.ies
     WHERE schema_name IS NOT NULL AND ($1::text IS NULL OR schema_name = $1)
     ORDER BY schema_name`,
    [onlySchema ?? null],
  );
  if (onlySchema !== undefined && rows.length === 0) {
    throw new Error(`No IES uses the schema ${onlySchema}.`);
  }
  const schemas = rows.map((row) => row.schema_name);
  const pending = await schemasWithPendingMigrations(db, schemas);
  await setAside(db, pending);
  const migrationError = errorOf(() => migrateEvery(pending));
  await bringBackMigrated(db, schemas, migrationError);
  if (migrationError !== undefined) throw migrationError;
  console.log(
    `${rows.length} IES schema(s) up to date; ${pending.length} migrated.`,
  );
}

/** Tries every schema before failing: one that fails must not stop the next. */
function migrateEvery(schemas: string[]): void {
  const failures = schemas
    .map((schema) => errorOf(() => migrateSchema(schema)))
    .filter((error) => error !== undefined);
  if (failures.length > 0) throw failures[0];
}

function migrateSchema(schema: string): void {
  console.log(`Migrating ${schema}...`);
  execFileSync(
    process.execPath,
    [prismaCli, 'migrate', 'deploy', '--config', 'prisma.tenant.config.ts'],
    { stdio: 'inherit', env: { ...process.env, TENANT_SCHEMA: schema } },
  );
}

/**
 * Schemas missing at least one migration of prisma/tenant/migrations: no
 * schema yet, no `_prisma_migrations` table, or a migration not finished.
 */
async function schemasWithPendingMigrations(
  db: pg.Pool,
  schemas: string[],
): Promise<string[]> {
  const expected = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const pending: string[] = [];
  for (const schema of schemas) {
    const applied = await appliedMigrations(db, schema);
    if (expected.some((name) => !applied.has(name))) pending.push(schema);
  }
  return pending;
}

async function appliedMigrations(
  db: pg.Pool,
  schema: string,
): Promise<Set<string>> {
  const table = `${pg.escapeIdentifier(schema)}._prisma_migrations`;
  const { rows: found } = await db.query<{ exists: boolean }>(
    'SELECT to_regclass($1) IS NOT NULL AS exists',
    [table],
  );
  if (!found[0]?.exists) return new Set();
  const { rows } = await db.query<{ migration_name: string }>(
    `SELECT migration_name FROM ${table}
     WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
  );
  return new Set(rows.map((row) => row.migration_name));
}

/** Marks the schemas as unavailable and takes them out of the views. */
async function setAside(db: pg.Pool, schemas: string[]): Promise<void> {
  if (schemas.length === 0) return;
  await rebuildViews(db, async (client) => {
    await client.query(
      `UPDATE public.ies SET schema_unavailable_since = now()
       WHERE schema_name = ANY($1) AND schema_unavailable_since IS NULL`,
      [schemas],
    );
    return areReadByViews(client, schemas);
  });
}

/**
 * Puts the schemas without pending migrations back in the views, also after a
 * failure of another one. If the rebuild fails too, it is only logged: the
 * migration error explains the failed deploy.
 */
async function bringBackMigrated(
  db: pg.Pool,
  schemas: string[],
  migrationError: unknown,
): Promise<void> {
  const failed = new Set(await schemasWithPendingMigrations(db, schemas));
  const migrated = schemas.filter((schema) => !failed.has(schema));
  try {
    await rebuildViews(db, async (client) => {
      const { rowCount } = await client.query(
        `UPDATE public.ies SET schema_unavailable_since = NULL
         WHERE schema_name = ANY($1) AND schema_unavailable_since IS NOT NULL`,
        [migrated],
      );
      return (rowCount ?? 0) > 0 || (await missesAvailableIes(client));
    });
  } catch (rebuildError) {
    if (migrationError === undefined) throw rebuildError;
    console.error('Could not rebuild the consolidated views:', rebuildError);
  }
  if (failed.size > 0) {
    console.error(`Left out of the views: ${[...failed].join(', ')}.`);
  }
}

/**
 * Runs `change` and, when it answers true, rebuilds the views in the same
 * transaction, so nobody sees them missing. Replacing a view waits for the
 * queries that read it and holds back the new ones: after LOCK_TIMEOUT it gives
 * up, nothing changes and the next run tries again.
 */
async function rebuildViews(
  db: pg.Pool,
  change: (client: pg.PoolClient) => Promise<boolean>,
): Promise<void> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
    if (await change(client)) {
      await client.query('SELECT public.bdv_refresh_consolidated_views()');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/** Whether a view public.v_* reads a table of any of the schemas. */
async function areReadByViews(
  client: pg.PoolClient,
  schemas: string[],
): Promise<boolean> {
  const { rows } = await client.query<{ found: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM pg_depend d
       JOIN pg_rewrite r ON r.oid = d.objid
       JOIN pg_class v ON v.oid = r.ev_class
       JOIN pg_class t ON t.oid = d.refobjid
       JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE d.classid = 'pg_rewrite'::regclass
         AND d.refclassid = 'pg_class'::regclass
         AND v.relnamespace = 'public'::regnamespace
         AND v.relname = 'v_' || t.relname
         AND n.nspname = ANY($1)
     ) AS found`,
    [schemas],
  );
  return rows[0]?.found === true;
}

/** Whether the views lack an IES that is not marked as unavailable. */
async function missesAvailableIes(client: pg.PoolClient): Promise<boolean> {
  const { rows } = await client.query<{ found: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM public.bdv_ies_missing_from_views() AS missing(id)
       JOIN public.ies i ON i.id = missing.id
       WHERE i.schema_unavailable_since IS NULL
     ) AS found`,
  );
  return rows[0]?.found === true;
}

function errorOf(work: () => void): unknown {
  try {
    work();
    return undefined;
  } catch (error) {
    return error;
  }
}
