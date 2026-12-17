/** Load the development dataset in dependency order. */
import { readFileSync } from 'node:fs';
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import pg from 'pg';
import type { PoolClient } from 'pg';

const DATABASE_URL = process.env['DATABASE_URL'];
const SEED_PASSWORD = process.env['SEED_PASSWORD'];

if (!['development', 'test'].includes(process.env['NODE_ENV'] ?? '')) {
  throw new Error(
    'The test seed runs only when NODE_ENV is development or test.',
  );
}
if (!DATABASE_URL) {
  throw new Error('DATABASE_URL is required.');
}
if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) {
  throw new Error('SEED_PASSWORD is required (at least 8 characters).');
}

interface SeedUser {
  email: string;
  name: string;
  role: 'ADMIN' | 'SUPERVISOR';
}
/** User plus its better-auth credential account (accountId = user id). */
async function upsertUser(
  db: PoolClient,
  user: SeedUser,
  passwordHash: string,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO "user" (id, name, email, "emailVerified", role)
     VALUES ($1, $2, $3, true, $4)
     ON CONFLICT (email) DO UPDATE SET email = "user".email
     RETURNING id`,
    [randomUUID(), user.name, user.email, user.role],
  );
  const userId = rows[0]!.id;
  await db.query(
    `INSERT INTO account (id, "accountId", "providerId", "userId", password, "updatedAt")
     SELECT $1, $2, 'credential', $2, $3, now()
     WHERE NOT EXISTS (
       SELECT 1 FROM account WHERE "userId" = $2 AND "providerId" = 'credential')`,
    [randomUUID(), userId, passwordHash],
  );
  return userId;
}

async function inTransaction<T>(
  db: PoolClient,
  work: () => Promise<T>,
): Promise<T> {
  await db.query('BEGIN');
  try {
    const result = await work();
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

const pool = new pg.Pool({ connectionString: DATABASE_URL });
const client = await pool.connect();
try {
  const passwordHash = await hashPassword(SEED_PASSWORD);
  const load = (file: string) =>
    client.query(
      readFileSync(new URL('./seeds/' + file, import.meta.url), 'utf8'),
    );
  await load('01-public.sql');
  await inTransaction(client, async () => {
    await upsertUser(
      client,
      { email: 'admin@example.com', name: 'Daniela Pardo', role: 'ADMIN' },
      passwordHash,
    );
    await upsertUser(
      client,
      {
        email: 'supervisor@example.com',
        name: 'Andrés Molina',
        role: 'SUPERVISOR',
      },
      passwordHash,
    );
  });
  execFileSync(process.execPath, ['scripts/migrate-tenants.ts'], {
    stdio: 'inherit',
  });
  await load('02-tenant.sql');
  console.log('Seed completed.');
} finally {
  client.release();
  await pool.end();
}
