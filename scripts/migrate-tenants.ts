/**
 * Creates or migrates the Postgres schema of every IES (prisma/tenant).
 *
 *   node scripts/migrate-tenants.ts                   # every IES in public.ies
 *   node scripts/migrate-tenants.ts ies_demo_active   # only that schema
 *
 * Run it after `npm run db:migrate` (public) and every time an IES is created
 * or a tenant migration is added. `prisma migrate deploy` creates the schema
 * when it does not exist. At the end it refreshes the consolidated views
 * public.v_* that the Secretariat reports read.
 */
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import pg from 'pg';

const SCHEMA_NAME = /^ies_[a-z0-9_]{2,40}$/;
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
  for (const { schema_name: schema } of rows) {
    console.log(`Migrating ${schema}...`);
    execFileSync(
      process.execPath,
      [prismaCli, 'migrate', 'deploy', '--config', 'prisma.tenant.config.ts'],
      { stdio: 'inherit', env: { ...process.env, TENANT_SCHEMA: schema } },
    );
  }
  await pool.query('SELECT public.bdv_refresh_consolidated_views()');
  console.log(`${rows.length} IES schema(s) up to date.`);
} finally {
  await pool.end();
}
