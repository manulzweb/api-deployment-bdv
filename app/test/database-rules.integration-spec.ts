import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

const SCHEMA = 'ies_demo_active';
const SETUP_TIMEOUT = 300_000;
const PRISMA_CLI = 'node_modules/prisma/build/index.js';

type GradeType = 'WEIGHTED' | 'CUMULATIVE' | 'PROGRESS';

interface GradeInput {
  grade?: number;
  progress?: number;
  status?: 'DRAFT' | 'SUBMITTED';
}

/**
 * The rules hold for plain SQL, so they hold for the API, for a script and for
 * anyone connected to the database. Each test runs in a transaction that is
 * rolled back.
 */
describe('Database rules (migrations, seed and direct SQL)', () => {
  let container: StartedTestContainer;
  let pool: pg.Pool;
  let db: pg.PoolClient;
  let env: NodeJS.ProcessEnv;

  const run = (...args: string[]) =>
    execFileSync(process.execPath, args, { env, stdio: 'pipe' });

  const one = async (sql: string, params: unknown[] = []): Promise<string> => {
    const { rows } = await db.query<{ id: string }>(sql, params);
    const [row] = rows;
    if (!row) throw new Error(`No rows: ${sql}`);
    return row.id;
  };

  const iesId = () =>
    one('SELECT id FROM public.ies WHERE schema_name = $1', [SCHEMA]);
  const adminId = () =>
    one(`SELECT id FROM public."user" WHERE role = 'ADMIN' LIMIT 1`);
  const openPeriodId = () =>
    one(`SELECT id FROM public.academic_periods WHERE status = 'OPEN' LIMIT 1`);

  /** Rejection that leaves the transaction usable. */
  const expectRejected = async (
    work: () => Promise<unknown>,
    message: RegExp,
  ) => {
    await db.query('SAVEPOINT attempt');
    await expect(work()).rejects.toThrow(message);
    await db.query('ROLLBACK TO SAVEPOINT attempt');
  };

  const addCutoff = (
    versionId: string,
    position: number,
    weight: number | null,
  ) =>
    one(
      `INSERT INTO public.grading_model_components
         (id, version_id, position, name, weight_pct, updated_at)
       VALUES ($1, $2, $3, $4, $5, now()) RETURNING id`,
      [randomUUID(), versionId, position, `Cutoff ${position}`, weight],
    );

  const publish = async (versionId: string) =>
    db.query(
      `UPDATE public.grading_model_versions
       SET status = 'PUBLISHED', published_at = now(), published_by_id = $2
       WHERE id = $1`,
      [versionId, await adminId()],
    );

  /** DRAFT version that declares `count` cutoffs and has one per weight. */
  const draftModel = async (
    count: number,
    weights: (number | null)[],
    gradeType: GradeType = 'WEIGHTED',
  ) => {
    const modelId = await one(
      `INSERT INTO public.grading_models (id, code, name, model_type, updated_at)
       VALUES ($1, $2, 'Test model', 'CUTOFFS', now()) RETURNING id`,
      [randomUUID(), randomUUID()],
    );
    const versionId = await one(
      `INSERT INTO public.grading_model_versions
         (id, grading_model_id, version, scale_min, scale_max, passing_grade, periodicity, updated_at)
       VALUES ($1, $2, 1, 0, 5, 3, 'SEMIANNUAL', now()) RETURNING id`,
      [randomUUID(), modelId],
    );
    await db.query(
      `INSERT INTO public.cutoff_configs
         (version_id, cutoff_count, grade_type, project_progress, updated_at)
       VALUES ($1, $2, $3::public."CutoffGradeType", $4, now())`,
      [versionId, count, gradeType, gradeType === 'PROGRESS' ? true : null],
    );
    const cutoffs: string[] = [];
    for (const [index, weight] of weights.entries()) {
      cutoffs.push(await addCutoff(versionId, index + 1, weight));
    }
    return { modelId, versionId, cutoffs };
  };

  const assign = async (versionId: string, ies?: string) =>
    db.query(
      `INSERT INTO public.ies_grading_models
         (id, ies_id, program_id, version_id, from_period_id, registered_by_id)
       SELECT $1, p.ies_id, p.id, $2, $3, $4 FROM public.programs p
       WHERE p.ies_id = $5 LIMIT 1`,
      [
        randomUUID(),
        versionId,
        await openPeriodId(),
        await adminId(),
        ies ?? (await iesId()),
      ],
    );

  const createRecord = async (versionId: string) =>
    one(
      `INSERT INTO ${SCHEMA}.tracking_records
         (id, beneficiary_id, period_id, program_id, semester, version_id, updated_at)
       SELECT $1, b.id, $2, b.program_id, 1, $3, now()
       FROM ${SCHEMA}.beneficiaries b ORDER BY b.document_number LIMIT 1
       RETURNING id`,
      [randomUUID(), await openPeriodId(), versionId],
    );

  /** Published model in use by the IES, and the tracking record of a student. */
  const recordWith = async (
    weights: (number | null)[],
    gradeType: GradeType = 'WEIGHTED',
  ) => {
    const model = await draftModel(weights.length, weights, gradeType);
    await publish(model.versionId);
    await assign(model.versionId);
    return { ...model, recordId: await createRecord(model.versionId) };
  };

  const addGrade = (
    recordId: string,
    cutoffId: string | undefined,
    { grade = 4, progress, status = 'SUBMITTED' }: GradeInput = {},
  ) =>
    one(
      `INSERT INTO ${SCHEMA}.cutoff_grades
         (id, tracking_record_id, component_id, grade, progress_pct, status, submitted_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::${SCHEMA}."CutoffGradeStatus", now(), now())
       RETURNING id`,
      [randomUUID(), recordId, cutoffId, grade, progress ?? null, status],
    );

  const setRecord = (recordId: string, assignments: string) =>
    db.query(
      `UPDATE ${SCHEMA}.tracking_records SET ${assignments} WHERE id = $1`,
      [recordId],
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
    run(PRISMA_CLI, 'migrate', 'deploy');
    run('test/support/database-fixture.ts');
    pool = new pg.Pool({ connectionString: url });
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await pool?.end();
    await container?.stop();
  });

  beforeEach(async () => {
    db = await pool.connect();
    await db.query('BEGIN');
  });

  afterEach(async () => {
    await db.query('ROLLBACK');
    db.release();
  });

  it('runs the seed again without duplicating rows', async () => {
    run('test/support/database-fixture.ts');
    const { rows } = await db.query<{ models: number; students: number }>(
      `SELECT (SELECT count(*)::int FROM public.grading_models) AS models,
              (SELECT count(*)::int FROM public.v_beneficiaries) AS students`,
    );
    expect(rows).toEqual([{ models: 2, students: 2 }]);
  });

  describe('grading model', () => {
    it('accepts from 1 to 6 cutoffs', async () => {
      const six = await draftModel(6, [10, 10, 20, 20, 20, 20]);
      await publish(six.versionId);
      const single = await draftModel(1, [100]);
      await publish(single.versionId);

      await expectRejected(() => draftModel(7, []), /count_check/);
      await expectRejected(() => draftModel(0, []), /count_check/);
      const draft = await draftModel(3, []);
      await expectRejected(
        () => addCutoff(draft.versionId, 7, 10),
        /position_check/,
      );
    });

    it('is published only with the cutoffs it declares', async () => {
      const missing = await draftModel(3, [50, 50]);
      await expectRejected(
        () => publish(missing.versionId),
        /declares 3 components and has 2/,
      );
      const extra = await draftModel(3, [25, 25, 25, 25]);
      await expectRejected(
        () => publish(extra.versionId),
        /declares 3 components and has 4/,
      );
    });

    it('is published only when the weights add up to 100', async () => {
      const short = await draftModel(3, [30, 30, 30]);
      await expectRejected(() => publish(short.versionId), /add up to 100/);
      const partial = await draftModel(2, [100, null], 'CUMULATIVE');
      await expectRejected(() => publish(partial.versionId), /add up to 100/);

      const unweighted = await draftModel(2, [null, null], 'CUMULATIVE');
      await publish(unweighted.versionId);
    });

    it('is frozen once published, with its cutoffs', async () => {
      const { modelId, versionId, cutoffs } = await draftModel(3, [30, 30, 40]);
      await publish(versionId);

      await expectRejected(
        () => addCutoff(versionId, 4, 10),
        /create a new version/,
      );
      await expectRejected(
        () =>
          db.query(
            'UPDATE public.cutoff_configs SET cutoff_count = 6 WHERE version_id = $1',
            [versionId],
          ),
        /create a new version/,
      );
      await expectRejected(
        () =>
          db.query(
            'DELETE FROM public.grading_model_components WHERE id = $1',
            [cutoffs[2]],
          ),
        /create a new version/,
      );
      await expectRejected(
        () =>
          db.query('DELETE FROM public.grading_model_versions WHERE id = $1', [
            versionId,
          ]),
        /create a new version/,
      );
      await expectRejected(
        () =>
          db.query(
            `UPDATE public.grading_models SET model_type = 'SINGLE_GRADE' WHERE id = $1`,
            [modelId],
          ),
        /type of a grading model/,
      );

      const setStatus = (status: string) =>
        db.query(
          `UPDATE public.grading_model_versions
           SET status = $2::public."GradingModelVersionStatus" WHERE id = $1`,
          [versionId, status],
        );
      await setStatus('ARCHIVED');
      await expectRejected(() => setStatus('DRAFT'), /create a new version/);
    });

    it('can be deleted while it is a draft', async () => {
      const { versionId } = await draftModel(3, [30, 30, 40]);
      await db.query(
        'DELETE FROM public.grading_model_versions WHERE id = $1',
        [versionId],
      );
      const { rowCount } = await db.query(
        'SELECT 1 FROM public.grading_model_components WHERE version_id = $1',
        [versionId],
      );
      expect(rowCount).toBe(0);
    });

    it('is assigned to an IES only when it is published', async () => {
      const { versionId } = await draftModel(3, [30, 30, 40]);
      await expectRejected(() => assign(versionId), /Only a PUBLISHED/);
    });
  });

  describe('grades', () => {
    it('rejects a fourth cutoff for an IES that chose three', async () => {
      const { recordId, cutoffs } = await recordWith([30, 30, 40]);
      for (const cutoff of cutoffs) await addGrade(recordId, cutoff);

      const other = await draftModel(4, [25, 25, 25, 25]);
      await publish(other.versionId);
      await expectRejected(
        () => addGrade(recordId, other.cutoffs[3]),
        /does not belong to the grading model/,
      );
    });

    it('rejects a model that the IES does not use', async () => {
      const { versionId } = await draftModel(6, [10, 10, 20, 20, 20, 20]);
      await publish(versionId);
      await expectRejected(
        () => createRecord(versionId),
        /not assigned to this IES/,
      );
    });

    it('rejects changing the model of a record that has grades', async () => {
      const { recordId, cutoffs } = await recordWith([30, 30, 40]);
      await addGrade(recordId, cutoffs[0]);
      const seeded = await one(
        'SELECT version_id AS id FROM public.ies_grading_models WHERE program_id IS NULL LIMIT 1',
      );
      await expectRejected(
        () => setRecord(recordId, `version_id = '${seeded}'`),
        /grades of another grading model/,
      );
    });

    it('rejects grades out of the scale', async () => {
      const { recordId, cutoffs } = await recordWith([30, 30, 40]);
      await expectRejected(
        () => addGrade(recordId, cutoffs[0], { grade: 5.1 }),
        /out of the scale/,
      );
      await expectRejected(
        () => addGrade(recordId, cutoffs[0], { grade: -1 }),
        /out of the scale/,
      );
      await expectRejected(
        () => setRecord(recordId, 'final_grade = 80'),
        /out of the scale/,
      );
      await addGrade(recordId, cutoffs[0], { grade: 5 });
    });

    it('rejects skipping a cutoff', async () => {
      const { recordId, cutoffs } = await recordWith([30, 30, 40]);
      await addGrade(recordId, cutoffs[0]);
      await expectRejected(
        () => addGrade(recordId, cutoffs[2]),
        /cannot be skipped/,
      );
    });

    it('requires a progress that increases', async () => {
      const { recordId, cutoffs } = await recordWith([null, null], 'PROGRESS');
      await expectRejected(
        () => addGrade(recordId, cutoffs[0]),
        /progress percentage is required/,
      );
      await addGrade(recordId, cutoffs[0], { progress: 50 });
      await expectRejected(
        () => addGrade(recordId, cutoffs[1], { progress: 50 }),
        /must increase/,
      );
      await addGrade(recordId, cutoffs[1], { progress: 100 });
    });

    it('locks a submitted grade until it is reopened with a reason', async () => {
      const { recordId, cutoffs } = await recordWith([30, 30, 40]);
      const gradeId = await addGrade(recordId, cutoffs[0], { grade: 2 });
      const setGrade = (assignments: string) =>
        db.query(
          `UPDATE ${SCHEMA}.cutoff_grades SET ${assignments} WHERE id = $1`,
          [gradeId],
        );

      await expectRejected(() => setGrade('grade = 5'), /is locked/);
      await expectRejected(() => setGrade(`status = 'DRAFT'`), /is locked/);
      await expectRejected(
        () =>
          db.query(`DELETE FROM ${SCHEMA}.cutoff_grades WHERE id = $1`, [
            gradeId,
          ]),
        /is locked/,
      );
      await setGrade(`status = 'DRAFT', correction_reason = 'Typing error'`);
      await setGrade(`grade = 3, status = 'SUBMITTED'`);
    });
  });

  describe('closing', () => {
    const CLOSE = `status = 'CLOSED', closed_at = now()`;

    it('requires every grade and the observations of a risk case', async () => {
      const { recordId, cutoffs } = await recordWith([50, 50]);
      await addGrade(recordId, cutoffs[0]);
      await expectRejected(() => setRecord(recordId, CLOSE), /pending grades/);
      await addGrade(recordId, cutoffs[1]);
      await expectRejected(
        () => setRecord(recordId, `${CLOSE}, academic_status = 'FAILED'`),
        /observations_check/,
      );
      await setRecord(
        recordId,
        `${CLOSE}, academic_status = 'FAILED', observations = 'Needs support'`,
      );
    });

    it('locks a closed record until it is returned with a comment', async () => {
      const { recordId, cutoffs } = await recordWith([100]);
      const gradeId = await addGrade(recordId, cutoffs[0]);
      await setRecord(recordId, CLOSE);

      await expectRejected(
        () => setRecord(recordId, 'final_grade = 5'),
        /record is closed/,
      );
      await expectRejected(
        () =>
          db.query(
            `UPDATE ${SCHEMA}.cutoff_grades
             SET status = 'DRAFT', correction_reason = 'x' WHERE id = $1`,
            [gradeId],
          ),
        /record is closed/,
      );
      await expectRejected(
        () => setRecord(recordId, `status = 'CORRECTION_PENDING'`),
        /return_comment_check/,
      );
      await setRecord(
        recordId,
        `status = 'CORRECTION_PENDING', return_comment = 'Check cutoff 1'`,
      );
      await setRecord(recordId, 'final_grade = 5');
    });

    it('locks the records of a closed period', async () => {
      const { recordId, cutoffs } = await recordWith([100]);
      const period = await openPeriodId();
      await db.query('SAVEPOINT open_period');
      await db.query(
        `UPDATE public.academic_periods SET status = 'CLOSED' WHERE id = $1`,
        [period],
      );
      await expectRejected(
        () => addGrade(recordId, cutoffs[0]),
        /period is closed/,
      );
      await db.query('ROLLBACK TO SAVEPOINT open_period');

      await db.query(
        `INSERT INTO public.period_ies_configs
           (id, period_id, ies_id, closed, closed_at, updated_at)
         VALUES ($1, $2, $3, true, now(), now())
         ON CONFLICT (period_id, ies_id) DO UPDATE SET closed = true, closed_at = now()`,
        [randomUUID(), period, await iesId()],
      );
      await expectRejected(
        () => setRecord(recordId, 'final_grade = 5'),
        /period is closed/,
      );
    });

    it('deletes an open record with its draft grades', async () => {
      const { recordId, cutoffs } = await recordWith([100]);
      await addGrade(recordId, cutoffs[0], { status: 'DRAFT' });
      await db.query(`DELETE FROM ${SCHEMA}.tracking_records WHERE id = $1`, [
        recordId,
      ]);
      const { rowCount } = await db.query(
        `SELECT 1 FROM ${SCHEMA}.cutoff_grades WHERE tracking_record_id = $1`,
        [recordId],
      );
      expect(rowCount).toBe(0);
    });
  });

  it('rejects a program of another IES', async () => {
    const programId = await one(
      `INSERT INTO public.programs
         (id, ies_id, name, duration_semesters, schedule, updated_at)
       SELECT $1, id, 'Other program', 8, 'DAY', now()
       FROM public.ies WHERE schema_name <> $2 LIMIT 1 RETURNING id`,
      [randomUUID(), SCHEMA],
    );
    await expectRejected(
      () =>
        db.query(`UPDATE ${SCHEMA}.beneficiaries SET program_id = $1`, [
          programId,
        ]),
      /does not belong to the IES/,
    );
  });
});
