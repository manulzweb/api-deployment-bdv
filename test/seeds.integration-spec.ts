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

/** 300 beneficiaries in each of the four simulated and demo IES. */
const SIMULATED = 1200;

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
        'v_self_reports',
        'self_report_forms',
      ].map(count),
    ).then(async (rows) => [...rows, await countAnswers()]);

  /** Answer rows of every IES schema: the table is not in the views. */
  const countAnswers = async (): Promise<number> => {
    const { rows } = await db.query<{ schema_name: string }>(
      `SELECT schema_name FROM ies WHERE schema_name ~ '^ies_(sim|demo)_'`,
    );
    const counts = await Promise.all(
      rows.map(({ schema_name }) =>
        count(`"${schema_name}".self_report_answers`),
      ),
    );
    return counts.reduce((sum, n) => sum + n, 0);
  };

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

    // The demo schemas do not exist in ies yet: only seed.ts creates those IES.
    expect(await count('v_beneficiaries')).toBe(SIMULATED / 2);
    expect(await count('"user"')).toBe(0);
    expect(await count('v_tracking_records')).toBe(0);
    expect(await count(`academic_periods WHERE status = 'CLOSED'`)).toBe(0);
  });

  it('completes the data once the users exist', async () => {
    runSql('01-public.sql');
    run(['prisma/seed.ts']);
    runSql('02-tenant.sql');

    expect(await count(`v_beneficiaries WHERE id LIKE 'sim-%'`)).toBe(
      SIMULATED,
    );
    expect(await count('v_tracking_records')).toBe(SIMULATED * 3);
    expect(await count(`v_tracking_records WHERE status = 'CLOSED'`)).toBe(
      SIMULATED * 2,
    );
    expect(await count('v_cutoff_grades')).toBe(SIMULATED * (3 + 3 + 2));
    expect(
      await count(`v_tracking_records
        WHERE academic_status <> 'PASSED' AND observations IS NULL`),
    ).toBe(0);
    expect(await count(`academic_periods WHERE status = 'CLOSED'`)).toBe(2);
    expect(await count('v_evidences')).toBeGreaterThan(0);
    expect(await count('v_tasks')).toBeGreaterThan(0);
  });

  it('gives the open period self-reports with answers and a trend (HU-14)', async () => {
    // Closed periods keep the old JSON format; the open one has answer rows.
    expect(await count('v_self_reports WHERE answers IS NOT NULL')).toBe(
      SIMULATED * 2,
    );
    expect(
      await count(`v_self_reports
        WHERE answers IS NULL AND form_id = 'sim-form-2' AND trend IS NOT NULL`),
    ).toBe(SIMULATED);
    // 25 closed questions each, plus Q18 for whoever answered YES in Q17.
    expect(await countAnswers()).toBeGreaterThanOrEqual(SIMULATED * 25);
    expect(
      await count(`self_report_options o JOIN self_report_questions q
        ON q.id = o.question_id WHERE q.scored AND o.score IS NULL`),
    ).toBe(0);
    expect(
      await count(`self_report_forms WHERE id = 'sim-form-2' AND active`),
    ).toBe(1);
  });

  it('gives sim-form-2 its own copy of the questions, options and scores (HU-14)', async () => {
    const { rows } = await db.query<{
      questions: number;
      missingScores: number;
    }>(
      `SELECT jsonb_array_length(f.questions) AS questions,
              (SELECT count(*)::int
               FROM jsonb_array_elements(f.questions) q,
                    jsonb_array_elements(q -> 'options') o
               WHERE (q ->> 'scored')::boolean AND o -> 'score' = 'null'::jsonb
              ) AS "missingScores"
       FROM self_report_forms f WHERE f.id = 'sim-form-2'`,
    );
    expect(rows).toEqual([{ questions: 26, missingScores: 0 }]);
  });

  it('keeps an approved score and the stored trends when it runs again (HU-14)', async () => {
    const trends = () =>
      db.query(`SELECT id, trend FROM v_self_reports ORDER BY id`);
    const before = (await trends()).rows;
    // Stands in for an approved scoring: a score the demo scale does not use.
    await db.query(
      `UPDATE self_report_options SET score = 2.5 WHERE id = 'srq-01-always'`,
    );

    runSql('01-public.sql');
    runSql('02-tenant.sql');

    expect((await trends()).rows).toEqual(before);
    const { rows } = await db.query<{ score: string }>(
      `SELECT score::text AS score FROM self_report_options WHERE id = 'srq-01-always'`,
    );
    expect(rows).toEqual([{ score: '2.50' }]);
  });

  it('changes nothing when it runs again, as on every restart', async () => {
    const before = await totals();

    runSql('01-public.sql');
    run(['prisma/seed.ts']);
    runSql('02-tenant.sql');

    expect(await totals()).toEqual(before);
  });
});
