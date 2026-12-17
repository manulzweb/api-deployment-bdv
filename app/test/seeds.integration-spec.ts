// The development seed, run as docker-compose.yml runs it, against a real
// Postgres: the .sql files only fail there, on its constraints and triggers.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import pg from 'pg';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const prismaCli = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);

const SIMULATED = 183;
const ACTIVE = 112;

describe('Development seed (integration)', () => {
  let container: StartedTestContainer;
  let db: pg.Pool;
  let env: NodeJS.ProcessEnv;

  const run = (args: string[], extra: NodeJS.ProcessEnv = {}) =>
    execFileSync(process.execPath, args, {
      env: { ...env, ...extra },
      stdio: 'pipe',
    });
  const runSql = (file: string) =>
    run([prismaCli, 'db', 'execute', '--file', `prisma/seeds/${file}`]);
  const count = async (from: string): Promise<number> => {
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${from}`,
    );
    return rows[0]?.n ?? 0;
  };
  /** Rows of every table the seed fills, to compare two runs. */
  const totals = () =>
    Promise.all(
      [
        '"user"',
        'account',
        'ies_grading_models',
        'period_ies_configs',
        'v_beneficiaries',
        'v_tracking_records',
        'v_cutoff_grades',
        'v_promotions',
        'v_evidences',
        'v_tasks',
      ].map(count),
    );

  beforeAll(async () => {
    const password = randomBytes(16).toString('hex');
    container = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    const url = `postgres://postgres:${password}@${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
    env = {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: url,
      SEED_PASSWORD: randomBytes(16).toString('hex'),
    };
    run([prismaCli, 'migrate', 'deploy']);
    db = new pg.Pool({ connectionString: url });
  });

  afterAll(async () => {
    await db?.end();
    await container?.stop();
  });

  it('refuses to run outside development and test', () => {
    for (const NODE_ENV of ['production', 'staging', '']) {
      expect(() => run(['prisma/seed.ts'], { NODE_ENV })).toThrow(
        /only when NODE_ENV is development or test/,
      );
    }
  });

  it('loads only shared rows and beneficiaries while there are no users', async () => {
    runSql('01-public.sql');
    run(['scripts/migrate-tenants.ts']);
    runSql('02-tenant.sql');

    expect(await count('v_beneficiaries')).toBe(SIMULATED);
    expect(await count('"user"')).toBe(0);
    expect(await count('v_tracking_records')).toBe(0);
    expect(await count(`academic_periods WHERE status = 'CLOSED'`)).toBe(0);
  });

  it('completes the data once the users exist', async () => {
    run(['prisma/seed.ts']);

    expect(await count(`v_beneficiaries WHERE id LIKE 'sim-%'`)).toBe(
      SIMULATED,
    );
    expect(await count('v_tracking_records')).toBe(SIMULATED * 2 + ACTIVE);
    expect(await count(`v_tracking_records WHERE status = 'CLOSED'`)).toBe(
      SIMULATED * 2,
    );
    expect(await count('v_cutoff_grades')).toBe(
      SIMULATED * 6 + 41 * 2 + ACTIVE * 2,
    );
    expect(
      await count(`v_tracking_records
        WHERE academic_status <> 'PASSED' AND observations IS NULL`),
    ).toBe(0);
    expect(await count(`academic_periods WHERE status = 'CLOSED'`)).toBe(2);
    expect(await count('ies')).toBe(4);
    expect(await count(`ies WHERE tax_id ~ '^[0-9]{9}-[0-9]$'`)).toBe(4);
    expect(await count(`"user" WHERE status = 'INACTIVE'`)).toBe(71);
    expect(await count('ies_grading_models')).toBe(4);
    expect(await count('programs WHERE active')).toBe(12);
    expect(await count('programs WHERE NOT active')).toBe(8);
    expect(await count(`"user" WHERE role = 'IES_OPERATOR'`)).toBe(4);
    expect(await count(`v_beneficiaries WHERE status = 'ACTIVE'`)).toBe(ACTIVE);
    expect(await count('v_evidences')).toBeGreaterThan(0);
    expect(await count('v_tasks')).toBeGreaterThan(0);
  });

  it('changes nothing when it runs again, as on every restart', async () => {
    const before = await totals();

    run(['prisma/seed.ts']);

    expect(await totals()).toEqual(before);
  });
});
