/**
 * Creates or migrates the Postgres schema of every IES (prisma/tenant).
 *
 *   node scripts/migrate-tenants.ts                   # every IES in public.ies
 *   node scripts/migrate-tenants.ts ies_demo_active   # only that schema
 *
 * Run it after `npm run db:migrate` (public) and every time an IES is created
 * or a tenant migration is added. `prisma migrate deploy` creates the schema
 * when it does not exist. Postgres refuses to drop or retype a column that a
 * view reads, so when a schema has pending migrations the consolidated views
 * public.v_* (Secretariat reports) that read IES tables are dropped first. The
 * views are rebuilt at the end, even when an IES fails.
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
  const { rows } = await pool.query<{ schema_name: string }>(
    `SELECT schema_name FROM public.ies
     WHERE schema_name IS NOT NULL AND ($1::text IS NULL OR schema_name = $1)
     ORDER BY schema_name`,
    [onlySchema ?? null],
  );
  if (onlySchema !== undefined && rows.length === 0) {
    throw new Error(`No IES uses the schema ${onlySchema}.`);
  }
  const pending = await schemasWithPendingMigrations(
    pool,
    rows.map((row) => row.schema_name),
  );
  if (pending.length > 0) await dropViewsOverTenantTables(pool);
  await runThenRefreshViews(pool, () => migrateEvery(pending));
  console.log(
    `${rows.length} IES schema(s) up to date; ${pending.length} migrated.`,
  );
} finally {
  await pool.end();
}

/**
 * Tries every schema before failing: the views union the columns of all of them,
 * so one that fails must not leave the next ones without the new columns.
 */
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

/** Drops the views public.v_* that read a table of any IES schema. */
async function dropViewsOverTenantTables(db: pg.Pool): Promise<void> {
  const { rows: views } = await db.query<{ name: string }>(
    `SELECT DISTINCT v.relname AS name
     FROM pg_depend d
     JOIN pg_rewrite r ON r.oid = d.objid
     JOIN pg_class v ON v.oid = r.ev_class
     JOIN pg_class t ON t.oid = d.refobjid
     JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE v.relkind = 'v'
       AND v.relnamespace = 'public'::regnamespace
       AND v.relname LIKE 'v\\_%'
       AND n.nspname IN (SELECT schema_name FROM public.ies)`,
  );
  for (const { name } of views) {
    await db.query(`DROP VIEW IF EXISTS public.${pg.escapeIdentifier(name)}`);
  }
}

/**
 * Runs the migrations and then rebuilds the views, also after a failure. A
 * failure while rebuilding is logged and the migration error is the one
 * thrown, so the cause of the failed deploy is not hidden.
 */
async function runThenRefreshViews(
  db: pg.Pool,
  migrate: () => void,
): Promise<void> {
  const migrationError = errorOf(migrate);
  try {
    await db.query('SELECT public.bdv_refresh_consolidated_views()');
  } catch (refreshError) {
    if (migrationError === undefined) throw refreshError;
    // The migration error explains the failed deploy; this one is secondary.
    console.error('Could not rebuild the consolidated views:', refreshError);
  }
  if (migrationError !== undefined) throw migrationError;
}

function errorOf(work: () => void): unknown {
  try {
    work();
    return undefined;
  } catch (error) {
    return error;
  }
}
