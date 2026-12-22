import assert from 'node:assert/strict';
import pg from 'pg';
import { execFileSync } from 'node:child_process';
import { campuses } from './catalog.mjs';
import { setup } from './setup.mjs';

const mode = process.argv[2];
assert(
  [
    'demo',
    'all',
    'historical',
    'reset-historical',
    'validate',
    'reports',
  ].includes(mode),
);
const env = process.env;
assert(
  ['development', 'test'].includes(env.NODE_ENV),
  'Local development or isolated tests only',
);
let url;
if (env.NODE_ENV === 'development') {
  assert.equal(env.POSTGRES_HOST, 'db');
  assert.equal(env.POSTGRES_DB, 'bdv');
  url = new URL('postgresql://db/bdv');
  url.port = env.POSTGRES_PORT;
  url.username = env.POSTGRES_USER;
  url.password = env.POSTGRES_PASSWORD;
} else {
  url = new URL(env.DATABASE_URL);
  assert(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.notEqual(url.pathname, '/bdv');
}
env.DATABASE_URL = url.href;
const db = new pg.Client({ connectionString: url.href });
async function transaction(fn) {
  await db.query('BEGIN');
  try {
    await db.query("SET LOCAL TIME ZONE 'America/Bogota'");
    const value = await fn();
    await db.query('COMMIT');
    return value;
  } catch (e) {
    await db.query('ROLLBACK');
    throw e;
  }
}
async function run() {
  await db.connect();
  try {
    assert(
      (await db.query('SELECT pg_try_advisory_lock(20261222) ok')).rows[0].ok,
      'Another demo load is running',
    );
    if (mode === 'validate')
      return await (await import('./verify.mjs')).verify(db);
    if (mode === 'reports')
      return await (await import('./reports.mjs')).reports(db);
    const selected = campuses.filter(
      (c) => mode === 'all' || c.historical === (mode !== 'demo'),
    );
    const hash = await transaction(() => setup(db, selected));
    execFileSync(process.execPath, ['scripts/migrate-tenants.ts'], {
      stdio: 'inherit',
    });
    if (env.NODE_ENV === 'development')
      execFileSync(process.execPath, ['scripts/grant-app-role.ts'], {
        stdio: 'inherit',
      });
    const { populate } = await import('./populate.mjs');
    await transaction(async () => {
      await populate(db, selected, hash, mode === 'reset-historical');
      await (await import('./verify.mjs')).verify(db);
    });
    if (mode === 'all' || mode === 'demo')
      await (await import('./reports.mjs')).reports(db);
  } finally {
    await db.end();
  }
}
run().catch((e) => {
  console.error(
    e.message,
    e.constraint ?? '',
    e.where ?? '',
    e.stack?.split('\n').slice(1, 6).join('\n'),
  );
  process.exitCode = 1;
});
