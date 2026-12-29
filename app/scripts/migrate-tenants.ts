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
 * that is being migrated. A schema with migrations this image does not know
 * belongs to a newer version and is left as it is.
 *
 * A migration cut short, by a restart for example, is rolled back and applied
 * again. One that failed with an error waits for a person (P3009).
 */
import { config } from 'dotenv';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import pg from 'pg';

// docker compose reads .env at the repository root; an app/.env, if any, wins.
config({ path: ['.env', '../.env'], quiet: true });

const SCHEMA_NAME = /^ies_[a-z0-9_]{2,40}$/;
// Relative to the working directory, like prisma.tenant.config.ts.
const MIGRATIONS_DIR = 'prisma/tenant/migrations';
/** Holds no rows: it gives the views their columns while there is no IES. */
const TEMPLATE_SCHEMA = 'bdv_template';
const LOCK_TIMEOUT = '3s';
const TURN_LOCK = 'bdv:migrate-tenants';
const TURN_RETRY_MS = 500;
/**
 * A statement that writes rows, at the start of a line or after a semicolon.
 * It does not see writes hidden in a function call or dynamic SQL.
 */
const CHANGES_DATA =
  /(?:^|;)\s*(?:BEGIN\s+)?(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|WITH|COPY)\b/im;
const prismaCli = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);

interface SchemaState {
  /** Has not finished every migration of this image. */
  pending: boolean;
  /** Has a migration that this image does not know. */
  ahead: boolean;
  /** Started and never finished, with no error recorded. */
  interrupted: string[];
}

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required.');
}
const onlySchema = process.argv[2];
if (onlySchema !== undefined && !SCHEMA_NAME.test(onlySchema)) {
  throw new Error(`Invalid schema name: ${onlySchema}`);
}

/** Set when the connection that holds the lock drops: another run may start. */
let turnLost = false;
const pool = new pg.Pool({ connectionString: databaseUrl });
/** Exit code when only some IES failed: the rest of the system can start. */
const SOME_IES_FAILED = 3;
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
    turnLost = true;
    log('error', `Migration lock connection lost: ${error.message}`);
  });
  for (let attempt = 0; ; attempt += 1) {
    const { rows } = await client.query<{ taken: boolean }>(
      'SELECT pg_try_advisory_lock(hashtext($1)) AS taken',
      [TURN_LOCK],
    );
    if (rows[0]?.taken) return client;
    if (attempt === 0) log('warn', 'Waiting for another migrator to finish.');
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
  const states = await readStates(db, schemas);
  const ahead = schemas.filter((schema) => states.get(schema)?.ahead);
  if (ahead.length > 0) {
    log(
      'warn',
      `Migrated by a newer version, left as is: ${ahead.join(', ')}.`,
    );
  }
  const known = schemas.filter((schema) => !ahead.includes(schema));
  const pending = known.filter((schema) => states.get(schema)?.pending);
  // Neither this image nor its API can work with these.
  const stuck = ahead.filter((schema) => states.get(schema)?.pending);
  await setAside(db, [...pending, ...stuck]);
  const migrationError = errorOf(() => migrateEvery(pending, states));
  await bringBackMigrated(db, known, migrationError);
  if (onlySchema === undefined && migrationError === undefined) {
    await keepViewsWithoutIes(db);
  }
  if (migrationError !== undefined || stuck.length > 0) {
    if (migrationError !== undefined) console.error(migrationError);
    log('error', 'Some IES schemas could not be migrated.', {
      code: 'IES_MIGRATION_FAILED',
      ...(stuck.length > 0 && { newerButIncomplete: stuck }),
    });
    process.exitCode = SOME_IES_FAILED;
    return;
  }
  log(
    'info',
    `${known.length} IES schema(s) up to date; ${pending.length} migrated.`,
  );
}

/**
 * Migrates the template and creates the views that are missing, so an
 * installation with no IES answers with empty figures.
 */
async function keepViewsWithoutIes(db: pg.Pool): Promise<void> {
  const states = await readStates(db, [TEMPLATE_SCHEMA]);
  const state = states.get(TEMPLATE_SCHEMA);
  if (state?.ahead) return;
  if (state?.pending) {
    await dropViewsOfTemplate(db);
    migrateSchema(TEMPLATE_SCHEMA, state.interrupted);
  }
  await rebuildViews(db, async (client) => {
    const { rows } = await client.query<{ missing: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM unnest(public.bdv_consolidated_tables()) AS t(name)
         WHERE to_regclass('public.v_' || t.name) IS NULL
       ) AS missing`,
    );
    return rows[0]?.missing === true;
  });
}

/**
 * Postgres refuses to retype a column that a view reads. Views read the template
 * only when there is no IES, so dropping them hides no data.
 */
async function dropViewsOfTemplate(db: pg.Pool): Promise<void> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
    if (await areReadByViews(client, [TEMPLATE_SCHEMA])) {
      await client.query(`DO $$
        DECLARE name text;
        BEGIN
          FOREACH name IN ARRAY public.bdv_consolidated_tables() LOOP
            EXECUTE format('DROP VIEW IF EXISTS public.%I', 'v_' || name);
          END LOOP;
        END $$`);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/** Tries every schema before failing: one that fails must not stop the next. */
function migrateEvery(
  schemas: string[],
  states: ReadonlyMap<string, SchemaState>,
): void {
  const failures = schemas
    .map((schema) =>
      errorOf(() => migrateSchema(schema, states.get(schema)?.interrupted)),
    )
    .filter((error) => error !== undefined);
  if (failures.length > 0) throw failures[0];
}

function changesData(migration: string): boolean {
  const sql = readFileSync(
    `${MIGRATIONS_DIR}/${migration}/migration.sql`,
    'utf8',
  );
  return CHANGES_DATA.test(sql);
}

function migrateSchema(schema: string, interrupted: string[] = []): void {
  if (turnLost) throw new Error('The migration lock was lost; run again.');
  // The lock is ours, so nobody is running these migrations any more.
  for (const name of interrupted) {
    // PostgreSQL may have committed it just before the cut. Running DDL again
    // fails loudly; running a data change again would corrupt without a trace.
    if (changesData(name)) {
      throw new Error(
        `The interrupted migration ${name} in ${schema} changes data: it needs a person.`,
      );
    }
    log(
      'warn',
      `Applying again the interrupted migration ${name} in ${schema}.`,
    );
    prisma(schema, ['migrate', 'resolve', '--rolled-back', name]);
  }
  log('info', `Migrating ${schema}...`);
  prisma(schema, ['migrate', 'deploy']);
}

function prisma(schema: string, args: string[]): void {
  execFileSync(
    process.execPath,
    [prismaCli, ...args, '--config', 'prisma.tenant.config.ts'],
    { stdio: 'inherit', env: { ...process.env, TENANT_SCHEMA: schema } },
  );
}

/**
 * Where each schema stands against prisma/tenant/migrations. No schema or no
 * `_prisma_migrations` table counts as pending.
 */
async function readStates(
  db: pg.Pool,
  schemas: string[],
): Promise<Map<string, SchemaState>> {
  const expected = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const states = new Map<string, SchemaState>();
  for (const schema of schemas) {
    states.set(schema, await readState(db, schema, expected));
  }
  return states;
}

async function readState(
  db: pg.Pool,
  schema: string,
  expected: string[],
): Promise<SchemaState> {
  const table = `${pg.escapeIdentifier(schema)}._prisma_migrations`;
  const { rows: found } = await db.query<{ exists: boolean }>(
    'SELECT to_regclass($1) IS NOT NULL AS exists',
    [table],
  );
  if (!found[0]?.exists) {
    return { pending: true, ahead: false, interrupted: [] };
  }
  const { rows } = await db.query<{
    name: string;
    finished: boolean;
    failed: boolean;
  }>(
    `SELECT migration_name AS name, finished_at IS NOT NULL AS finished,
            logs IS NOT NULL AS failed
     FROM ${table} WHERE rolled_back_at IS NULL`,
  );
  const applied = new Set(
    rows.filter((row) => row.finished).map((row) => row.name),
  );
  return {
    pending: expected.some((name) => !applied.has(name)),
    ahead: rows.some((row) => !expected.includes(row.name)),
    interrupted: rows
      .filter((row) => !row.finished && !row.failed)
      .map((row) => row.name),
  };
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
  const states = await readStates(db, schemas);
  const failed = new Set(
    schemas.filter((schema) => states.get(schema)?.pending),
  );
  const migrated = schemas.filter((schema) => !failed.has(schema));
  try {
    await rebuildViews(db, async (client) => {
      // Together with the views: a new IES takes no data before they read it,
      // so it never makes the consolidated figures partial.
      const provisioned = await client.query(
        `UPDATE public.ies SET schema_provisioned_at = now()
         WHERE schema_name = ANY($1) AND schema_provisioned_at IS NULL`,
        [migrated],
      );
      const { rowCount } = await client.query(
        `UPDATE public.ies SET schema_unavailable_since = NULL
         WHERE schema_name = ANY($1) AND schema_unavailable_since IS NOT NULL`,
        [migrated],
      );
      return (
        (provisioned.rowCount ?? 0) > 0 ||
        (rowCount ?? 0) > 0 ||
        (await missesAvailableIes(client))
      );
    });
  } catch (rebuildError) {
    if (migrationError === undefined) throw rebuildError;
    log('error', 'Could not rebuild the consolidated views.', {
      detail: String(rebuildError),
    });
  }
  if (failed.size > 0) {
    log('error', `Left out of the views: ${[...failed].join(', ')}.`);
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

/** One JSON line per event, next to the plain output of the Prisma CLI. */
function log(
  level: 'info' | 'warn' | 'error',
  message: string,
  details: Record<string, unknown> = {},
): void {
  const line = JSON.stringify({ level, message, ...details });
  if (level === 'info') console.log(line);
  else console.error(line);
}

function errorOf(work: () => void): unknown {
  try {
    work();
    return undefined;
  } catch (error) {
    return error;
  }
}
