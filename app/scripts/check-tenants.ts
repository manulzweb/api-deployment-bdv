// Says whether any IES was left behind by a migration. Exit code 1 when so:
// deployments and monitoring use it, they never read the database themselves.
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required.');
}

const db = new pg.Client({ connectionString: databaseUrl });
await db.connect();
try {
  // A mark seen while a migrator runs may be its work in progress: wait for it.
  // Asking again instead of blocking, as migrate-tenants.ts does.
  const turn = 'SELECT pg_try_advisory_lock(hashtext($1)) AS taken';
  // With a deadline: a migration that never ends must raise the alert too.
  const deadline = Date.now() + 10 * 60_000;
  while (!(await db.query(turn, ['bdv:migrate-tenants'])).rows[0].taken) {
    if (Date.now() > deadline) {
      throw new Error('The tenant migrator did not finish in 10 minutes.');
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  // Marked by migrate-tenants.ts; `operational` had data before the failure.
  const { rows } = await db.query<{ id: string; operational: boolean }>(
    `SELECT id, schema_provisioned_at IS NOT NULL AS operational
       FROM public.ies
      WHERE schema_name IS NOT NULL
        AND (schema_unavailable_since IS NOT NULL
             OR (schema_provisioned_at IS NOT NULL
                 AND id IN (SELECT public.bdv_ies_missing_from_views())))
      ORDER BY id`,
  );
  if (rows.length) {
    console.error(
      JSON.stringify({
        level: 'error',
        code: 'IES_MIGRATION_FAILED',
        message: 'Some IES are not up to date: see the tenant-migrator logs.',
        ies: rows,
      }),
    );
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ level: 'info', message: 'Every IES is up.' }));
  }
} finally {
  await db.end();
}
