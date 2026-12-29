/**
 * Creates the database role the API runs with: it reads and writes rows, but
 * changes no schema and creates no role. Run it as the owner, after the
 * migrations. The default privileges also cover IES schemas created later.
 */
import pg from 'pg';

const { DATABASE_URL, DB_APP_USER, DB_APP_PASSWORD } = process.env;
if (!DATABASE_URL || !DB_APP_USER || !DB_APP_PASSWORD) {
  throw new Error(
    'DATABASE_URL, DB_APP_USER and DB_APP_PASSWORD are required.',
  );
}

const client = new pg.Client({ connectionString: DATABASE_URL });
await client.connect();
try {
  const role = client.escapeIdentifier(DB_APP_USER);
  const password = client.escapeLiteral(DB_APP_PASSWORD);
  const { rows } = await client.query<{ owner: boolean }>(
    'SELECT current_user = $1 AS owner FROM pg_roles WHERE rolname = $1',
    [DB_APP_USER],
  );
  if (rows[0]?.owner) {
    throw new Error('DB_APP_USER must differ from the owner of the database.');
  }
  // PostgreSQL 16 lets only a superuser name the SUPERUSER attribute of an
  // existing role, and the owner of an external server usually is not one.
  const { rows: me } = await client.query<{ superuser: boolean }>(
    'SELECT rolsuper AS superuser FROM pg_roles WHERE rolname = current_user',
  );
  const exists = rows.length > 0;
  const limits =
    exists && !me[0]?.superuser ? '' : 'NOSUPERUSER NOCREATEDB NOCREATEROLE';
  await client.query(`${exists ? 'ALTER' : 'CREATE'} ROLE ${role}
    LOGIN ${limits} PASSWORD ${password}`);

  await client.query(`
    ALTER DEFAULT PRIVILEGES GRANT USAGE ON SCHEMAS TO ${role};
    ALTER DEFAULT PRIVILEGES GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${role};
    ALTER DEFAULT PRIVILEGES GRANT USAGE, SELECT ON SEQUENCES TO ${role};`);

  const schemas = await client.query<{ name: string }>(
    String.raw`SELECT nspname AS name FROM pg_namespace
      WHERE nspname IN ('public', 'bdv_template') OR nspname LIKE 'ies\_%'`,
  );
  for (const { name } of schemas.rows) {
    const schema = client.escapeIdentifier(name);
    await client.query(`
      GRANT USAGE ON SCHEMA ${schema} TO ${role};
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${schema} TO ${role};
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA ${schema} TO ${role};`);
  }
  console.log(`Role ${DB_APP_USER} ready on ${schemas.rows.length} schema(s).`);
} finally {
  await client.end();
}
