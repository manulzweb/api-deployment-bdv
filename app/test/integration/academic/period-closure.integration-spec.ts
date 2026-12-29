import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { INestApplicationContext } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { memoryAdapter } from 'better-auth/adapters/memory';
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
  vi,
} from 'vitest';
import { CommonModule } from '../../../src/common/common.module.js';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
  EnglishMode,
  RuleOperator,
} from '../../../src/common/enums/index.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { PrismaModule } from '../../../src/database/prisma.module.js';
import { AcademicPeriodsModule } from '../../../src/modules/academic-periods/academic-periods.module.js';
import { AcademicPeriodsService } from '../../../src/modules/academic-periods/services/academic-periods.service.js';
import { PeriodIesService } from '../../../src/modules/academic-periods/services/period-ies.service.js';
import { PeriodLifecycleService } from '../../../src/modules/academic-periods/services/period-lifecycle.service.js';
import { AcademicTrackingModule } from '../../../src/modules/academic-tracking/academic-tracking.module.js';
import { BeneficiaryEventsListener } from '../../../src/modules/academic-tracking/listeners/beneficiary-events.listener.js';
import { TrackingEventsListener } from '../../../src/modules/academic-tracking/listeners/tracking-events.listener.js';
import { TrackingCutoffGradesService } from '../../../src/modules/academic-tracking/services/tracking-cutoff-grades.service.js';
import { TrackingMetricsService } from '../../../src/modules/academic-tracking/services/tracking-metrics.service.js';
import { TrackingRecordsService } from '../../../src/modules/academic-tracking/services/tracking-records.service.js';
import { TrackingWorkflowService } from '../../../src/modules/academic-tracking/services/tracking-workflow.service.js';
import { AuditModule } from '../../../src/modules/audit/audit.module.js';
import type { AuthConfig } from '../../../src/modules/auth/config/auth.config.js';
import { createBetterAuth } from '../../../src/modules/auth/config/better-auth.config.js';
import { PasswordResetHooks } from '../../../src/modules/auth/config/password-reset-hooks.js';
import { AuthModule } from '../../../src/modules/auth/index.js';
import { BeneficiariesModule } from '../../../src/modules/beneficiaries/beneficiaries.module.js';
import { BeneficiaryRegistrationService } from '../../../src/modules/beneficiaries/services/beneficiary-registration.service.js';
import { BeneficiaryStatusService } from '../../../src/modules/beneficiaries/services/beneficiary-status.service.js';
import { BeneficiaryUpdateService } from '../../../src/modules/beneficiaries/services/beneficiary-update.service.js';
import { GradingModelsModule } from '../../../src/modules/grading-models/grading-models.module.js';
import { GRADING_MODEL_TEMPLATES } from '../../../src/modules/grading-models/rules/grading-model-templates.js';
import { GradingModelAssignmentsService } from '../../../src/modules/grading-models/services/grading-model-assignments.service.js';
import { GradingModelPublicationService } from '../../../src/modules/grading-models/services/grading-model-publication.service.js';
import { GradingModelsService } from '../../../src/modules/grading-models/services/grading-models.service.js';
import { IesModule } from '../../../src/modules/ies/ies.module.js';
import { MailModule } from '../../../src/modules/mail/mail.module.js';
import { ProgramsModule } from '../../../src/modules/programs/programs.module.js';
import { PromotionEventsListener } from '../../../src/modules/promotions/listeners/promotion-events.listener.js';
import { PromotionsModule } from '../../../src/modules/promotions/promotions.module.js';
import { PromotionContextService } from '../../../src/modules/promotions/services/promotion-context.service.js';
import { PromotionEvaluationRunner } from '../../../src/modules/promotions/services/promotion-evaluation-runner.service.js';
import { PromotionEvaluationsService } from '../../../src/modules/promotions/services/promotion-evaluations.service.js';
import { PromotionExceptionsService } from '../../../src/modules/promotions/services/promotion-exceptions.service.js';
import { PromotionExecutionService } from '../../../src/modules/promotions/services/promotion-execution.service.js';
import { StudentPromotionService } from '../../../src/modules/promotions/services/student-promotion.service.js';
import { RiskEngine } from '../../../src/modules/risk/services/risk-engine.service.js';
import { SelfReportDao } from '../../../src/modules/self-reports/dao/self-report.dao.js';
import { SelfReportsModule } from '../../../src/modules/self-reports/self-reports.module.js';
import { adminUser, operatorOf } from '../../helpers/users.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const PRISMA_CLI = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);
const IES_ID = 'ies-closure';
const SCHEMA = 'ies_closure';
const PROGRAM_ID = 'prog-closure';
const ACTIVE_ID = 'ben-active';
const SUSPENDED_ID = 'ben-suspended';

/**
 * Closures against writers, promotions against stale evaluations and the
 * writes that must work with a single connection. Each test has its own
 * period, whose code is the year, so they do not depend on one another.
 */
describe('Academic closure on Postgres (integration)', () => {
  let container: StartedTestContainer;
  let databaseUrl: string;
  let db: pg.Pool;
  let app: INestApplicationContext;
  let versionId: string;
  let components: string[];
  let year = 2030;
  let periodId: string;

  const admin = { ...adminUser, id: randomUUID() };
  const operator = { ...operatorOf(IES_ID), id: randomUUID() };

  function run(args: string[]): void {
    execFileSync(process.execPath, args, {
      cwd: ROOT,
      stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
    });
  }

  async function createApp(
    settings: Record<string, string> = {},
  ): Promise<INestApplicationContext> {
    const config: AuthConfig = {
      baseURL: 'http://localhost:3003',
      secret: randomBytes(32).toString('hex'),
      databaseUrl,
      trustedOrigins: ['http://localhost:3003'],
      jwtIssuer: 'http://localhost:3003',
      jwtAudience: 'http://localhost:3003',
    };
    const hooks = new PasswordResetHooks();
    const auth = createBetterAuth(
      config,
      memoryAdapter({
        user: [],
        session: [],
        account: [],
        verification: [],
        jwks: [],
        rateLimit: [],
      }),
      hooks,
    );
    const env = { NODE_ENV: 'test', DATABASE_URL: databaseUrl, ...settings };
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [() => env],
        }),
        PrismaModule,
        CommonModule,
        MailModule,
        AuditModule,
        AuthModule.forRoot({ config, auth, passwordResetHooks: hooks }),
        IesModule,
        ProgramsModule,
        AcademicPeriodsModule,
        GradingModelsModule,
        AcademicTrackingModule,
        BeneficiariesModule,
        SelfReportsModule,
        PromotionsModule,
      ],
    }).compile();
    return moduleRef.init();
  }

  async function createPeriod(): Promise<string> {
    year += 1;
    const period = await app.get(AcademicPeriodsService).create(
      {
        code: `${year}-1`,
        startDate: new Date(`${year}-01-15T05:00:00Z`),
        endDate: new Date(`${year}-06-30T23:59:59-05:00`),
        gradeDeadline: new Date(`${year}-07-15T23:59:59-05:00`),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );
    return period.id;
  }

  const setStatus = (id: string, status: 'ACTIVE' | 'SUSPENDED') =>
    db.query(
      `UPDATE ${SCHEMA}.beneficiaries
          SET status = $2::text::"${SCHEMA}"."BeneficiaryStatus",
              status_cause = CASE WHEN $2::text = 'SUSPENDED'
                THEN 'SUSPENSION'::"${SCHEMA}"."BeneficiaryStatusCause" END
        WHERE id = $1`,
      [id, status],
    );

  /** Closes a sheet with this grade in every cutoff. */
  async function closeSheet(sheetId: string, grade: number): Promise<void> {
    for (const componentId of components) {
      await db.query(
        `INSERT INTO ${SCHEMA}.cutoff_grades
           (id, tracking_record_id, component_id, grade, status, registered_by_id, submitted_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, 'SUBMITTED', $4, now(), now())
         ON CONFLICT DO NOTHING`,
        [sheetId, componentId, grade, admin.id],
      );
    }
    await db.query(
      `UPDATE ${SCHEMA}.tracking_records
          SET status = 'CLOSED', closed_at = now(), observations = 'Reviewed', final_grade = $2::numeric,
              normalized_grade = $2::numeric * 20,
              academic_status = (CASE WHEN $2::numeric >= 3 THEN 'PASSED' ELSE 'FAILED' END)::"${SCHEMA}"."AcademicStatus"
        WHERE id = $1`,
      [sheetId, grade],
    );
  }

  async function sheetOf(beneficiaryId: string, period = periodId) {
    const { rows } = await db.query<{ id: string; status: string }>(
      `SELECT id, status::text FROM ${SCHEMA}.tracking_records
        WHERE beneficiary_id = $1 AND period_id = $2`,
      [beneficiaryId, period],
    );
    const sheet = rows[0];
    if (!sheet) throw new Error(`No sheet for ${beneficiaryId}`);
    return sheet;
  }

  const statusOfPeriod = async () =>
    (await app.get(AcademicPeriodsService).findOne(periodId)).status;

  const closePeriod = () =>
    app.get(PeriodLifecycleService).close(periodId, { reason: 'End' }, admin);

  /**
   * Stops the next audited transaction right when it writes its audit entry:
   * its locks are held and nothing is committed yet.
   */
  function pauseNextTransaction() {
    const audit = app.get(AuditLogger);
    const record = audit.record.bind(audit);
    let arrive = (): void => undefined;
    let release = (): void => undefined;
    const reached = new Promise<void>((done) => {
      arrive = done;
    });
    const gate = new Promise<void>((done) => {
      release = done;
    });
    vi.spyOn(audit, 'record').mockImplementationOnce(async (entry, tx) => {
      arrive();
      await gate;
      return record(entry, tx);
    });
    return { reached, release };
  }

  async function waitForLockWaiter(): Promise<void> {
    await vi.waitFor(
      async () => {
        const { rows } = await db.query<{ waiting: number }>(
          `SELECT count(*)::int AS waiting FROM pg_stat_activity
            WHERE wait_event_type = 'Lock'`,
        );
        expect(rows[0]?.waiting).toBeGreaterThan(0);
      },
      { timeout: 3_000, interval: 25 },
    );
  }

  const settle = <T>(attempt: Promise<T>): Promise<T | Error> =>
    attempt.catch((error: unknown) =>
      error instanceof Error ? error : new Error(String(error)),
    );

  /**
   * Runs `second` while `first` is about to commit. `second` either ends on
   * its own (it did not notice the other) or waits, and then `first` commits.
   */
  async function race<A, B>(
    first: () => Promise<A>,
    second: () => Promise<B>,
  ): Promise<[A | Error, B | Error]> {
    const { reached, release } = pauseNextTransaction();
    const firstResult = settle(first());
    // An error before the audit entry must not leave the test waiting.
    await Promise.race([reached, firstResult]);
    const secondResult = settle(second());
    await Promise.race([secondResult, waitForLockWaiter()]).finally(release);
    return Promise.all([firstResult, secondResult]);
  }

  beforeAll(async () => {
    const password = randomBytes(16).toString('hex');
    container = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    databaseUrl = `postgres://postgres:${password}@${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
    db = new pg.Pool({ connectionString: databaseUrl });

    run([PRISMA_CLI, 'migrate', 'deploy']);
    await db.query(
      `INSERT INTO public.ies (id, name, tax_id, schema_name, status, updated_at)
       VALUES ($1, 'Closure IES', '888000222-1', $2, 'ACTIVE', now())`,
      [IES_ID, SCHEMA],
    );
    await db.query(
      `INSERT INTO public.programs (id, ies_id, name, duration_semesters, schedule, updated_at)
       VALUES ($1, $2, 'Systems Engineering', 10, 'DAY', now())`,
      [PROGRAM_ID, IES_ID],
    );
    await db.query(
      `INSERT INTO public."user"
         (id, name, email, "emailVerified", role, "iesId", status, "createdAt", "updatedAt")
       VALUES
         ($1, 'Closure Admin', 'closure-admin@example.com', true, 'ADMIN', null, 'ACTIVE', now(), now()),
         ($2, 'Closure Operator', 'closure-op@example.com', true, 'IES_OPERATOR', $3, 'ACTIVE', now(), now())`,
      [admin.id, operator.id, IES_ID],
    );
    run(['scripts/migrate-tenants.ts']);
    await db.query(
      `INSERT INTO ${SCHEMA}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, updated_at)
       SELECT id, id, id, id || '@example.com', '3001112233', 'School', $3, 2, '2026-02-01', 2026, 'ACTIVE', now()
         FROM unnest(ARRAY[$1, $2]) AS id`,
      [ACTIVE_ID, SUSPENDED_ID, PROGRAM_ID],
    );

    app = await createApp();
    const template = GRADING_MODEL_TEMPLATES.find(({ key }) => key === 'M1');
    if (!template) throw new Error('M1 template missing');
    const { version } = await app.get(GradingModelsService).create(
      {
        ...structuredClone(template.body),
        code: 'CLOSURE_M1',
        englishMode: EnglishMode.NOT_APPLICABLE,
        promotionRules: [
          {
            indicator: 'finalGrade',
            operator: RuleOperator.GTE,
            value: 3,
            blocking: true,
          },
        ],
      },
      admin,
    );
    await app.get(GradingModelPublicationService).publish(version.id, admin);
    versionId = version.id;
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM public.grading_model_components WHERE version_id = $1`,
      [versionId],
    );
    components = rows.map(({ id }) => id);
    await app.get(GradingModelAssignmentsService).assign(
      IES_ID,
      {
        versionId,
        fromPeriodId: await createPeriod(),
        programId: null,
        reason: 'Closure tests',
      },
      admin,
    );
  });

  afterAll(async () => {
    await app?.close();
    await db?.end();
    await container?.stop();
  });

  /** An open period where everything is ready to close. */
  beforeEach(async () => {
    await setStatus(ACTIVE_ID, 'ACTIVE');
    await setStatus(SUSPENDED_ID, 'ACTIVE');
    periodId = await createPeriod();
    await app.get(PeriodLifecycleService).open(periodId, admin);
    await app.get(TrackingEventsListener).waitForPending();
    await closeSheet((await sheetOf(ACTIVE_ID)).id, 4);
    // A suspended student does not stop the closure with a pending sheet.
    await setStatus(SUSPENDED_ID, 'SUSPENDED');
  });

  /** Leaves no other open period: promotions look for the next one. */
  afterEach(async () => {
    vi.restoreAllMocks();
    await app.get(PromotionEventsListener).waitForPending();
    await db.query(
      `UPDATE public.academic_periods SET status = 'CLOSED' WHERE status = 'OPEN'`,
    );
  });

  const returnSheet = async () =>
    app
      .get(TrackingWorkflowService)
      .returnForCorrection(
        (await sheetOf(ACTIVE_ID)).id,
        { reason: 'Wrong grade' },
        admin,
      );

  const requestIesClosure = () =>
    app
      .get(PeriodIesService)
      .requestClosure(
        { periodId, iesId: IES_ID },
        { reason: 'Done' },
        operator,
      );

  const approveIesClosure = () =>
    app
      .get(PeriodIesService)
      .approveClosure({ periodId, iesId: IES_ID }, {}, admin);

  const iesConfig = async () => {
    const { rows } = await db.query<{ closed: boolean; requested: boolean }>(
      `SELECT closed, closure_requested_at IS NOT NULL AS requested
         FROM public.period_ies_configs WHERE period_id = $1 AND ies_id = $2`,
      [periodId, IES_ID],
    );
    return rows[0];
  };

  describe('closing while a sheet changes', () => {
    it('sees the sheet returned for correction by a write in progress', async () => {
      const [returned, closed] = await race(returnSheet, closePeriod);

      expect(returned).not.toBeInstanceOf(Error);
      expect(closed).toMatchObject({ status: 409 });
      expect(await statusOfPeriod()).toBe('OPEN');
    });

    it('sees it too when only the IES closes', async () => {
      await requestIesClosure();

      const [returned, approved] = await race(returnSheet, approveIesClosure);

      expect(returned).not.toBeInstanceOf(Error);
      expect(approved).toMatchObject({ status: 409 });
      expect(await iesConfig()).toMatchObject({ closed: false });
    });

    it('sees the sheet reopened because the student is ACTIVE again', async () => {
      const { id } = await sheetOf(SUSPENDED_ID);
      await db.query(
        `UPDATE ${SCHEMA}.tracking_records SET status = 'CLOSED', closed_at = now() WHERE id = $1`,
        [id],
      );
      await setStatus(SUSPENDED_ID, 'ACTIVE');

      const [moved, closed] = await race(
        () =>
          app.get(BeneficiaryEventsListener).reconcile(SUSPENDED_ID, admin.id),
        closePeriod,
      );

      expect(moved).toBe(1);
      expect(closed).toMatchObject({ status: 409 });
    });

    it('does not deadlock with a self-report in progress', async () => {
      await db.query(
        `INSERT INTO public.self_report_forms (id, version, questions)
         VALUES ('closure-form', 1, '[]')`,
      );
      const target = { iesId: IES_ID, beneficiaryId: ACTIVE_ID, periodId };
      let closing: Promise<unknown> = Promise.resolve();

      await app.get(TenantTransactionRunner).run(IES_ID, async (tx) => {
        await app.get(SelfReportDao).create(
          {
            ...target,
            windowName: 'March',
            formId: 'closure-form',
            answers: [],
            trend: null,
            submittedAt: new Date(),
          },
          tx,
        );
        closing = settle(closePeriod());
        await waitForLockWaiter();
        await app.get(RiskEngine).recalculate(target, tx);
      });

      expect(await closing).toMatchObject({ status: 'CLOSED' });
    });

    const writers: Record<string, () => Promise<unknown>> = {
      'a returned sheet': returnSheet,
      'a grade': async () =>
        app.get(TrackingCutoffGradesService).upsertCutoffGrade(
          (await sheetOf(SUSPENDED_ID)).id,
          {
            componentId: components[0] ?? '',
            grade: 4,
            gradedOn: `${year}-03-10`,
            notGraded: false,
            submit: true,
          },
          operator,
        ),
      'the metrics': async () =>
        app
          .get(TrackingMetricsService)
          .updateMetrics(
            (await sheetOf(SUSPENDED_ID)).id,
            { observations: 'Late note' },
            operator,
          ),
      'a new sheet': async () => {
        // Registered after the deadline: the closure does not wait for it.
        const id = `late-${year}`;
        await db.query(
          `INSERT INTO ${SCHEMA}.beneficiaries
             (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, created_at, updated_at)
           VALUES ($1::text, $1::text, $1::text, $1::text || '@example.com', '3001112233', 'School', $2, 1, '2026-02-01', 2026, 'ACTIVE', $3, now())`,
          [id, PROGRAM_ID, new Date(`${year}-09-01T00:00:00Z`)],
        );
        return app
          .get(TrackingRecordsService)
          .create({ beneficiaryId: id, periodId }, operator)
          .finally(() => setStatus(id, 'SUSPENDED'));
      },
    };

    it.each(Object.keys(writers))(
      'does not let %s into a period that is closing',
      async (name) => {
        const snapshot = async () =>
          (
            await db.query(
              `SELECT t.id, t.status::text, t.observations, count(g.id)::int AS grades
                 FROM ${SCHEMA}.tracking_records t
                 LEFT JOIN ${SCHEMA}.cutoff_grades g ON g.tracking_record_id = t.id
                WHERE t.period_id = $1 GROUP BY t.id ORDER BY t.id`,
              [periodId],
            )
          ).rows;
        const before = await snapshot();

        const [closed, written] = await race(closePeriod, async () =>
          writers[name]?.(),
        );

        expect(closed).toMatchObject({ status: 'CLOSED' });
        expect(written).toMatchObject({ status: 409 });
        expect(await snapshot()).toEqual(before);
      },
    );
  });

  describe('two changes of the same period', () => {
    it('closes it only once', async () => {
      const [first, second] = await race(closePeriod, closePeriod);

      expect(first).toMatchObject({ status: 'CLOSED' });
      expect(second).toMatchObject({ status: 409 });
    });

    it('opens it only once', async () => {
      periodId = await createPeriod();
      const open = () => app.get(PeriodLifecycleService).open(periodId, admin);

      const [first, second] = await race(open, open);
      await app.get(TrackingEventsListener).waitForPending();

      expect(first).toMatchObject({ status: 'OPEN' });
      expect(second).toMatchObject({ status: 409 });
    });

    it('approves the closure of an IES only once', async () => {
      await requestIesClosure();

      const [first, second] = await race(approveIesClosure, approveIesClosure);

      expect(first).toMatchObject({ closed: true });
      expect(second).toMatchObject({ status: 409 });
    });

    it('does not reject a closure that is being approved', async () => {
      await requestIesClosure();

      const [, rejected] = await race(approveIesClosure, () =>
        app
          .get(PeriodIesService)
          .rejectClosure(
            { periodId, iesId: IES_ID },
            { reason: 'Not yet' },
            admin,
          ),
      );

      expect(rejected).toMatchObject({ status: 409 });
      expect(await iesConfig()).toEqual({ closed: true, requested: true });
    });

    it('does not change the calendar of a period that is closing', async () => {
      const [, updated] = await race(closePeriod, () =>
        app.get(AcademicPeriodsService).update(
          periodId,
          {
            gradeDeadline: new Date(`${year}-08-15T05:00:00Z`),
            reason: 'More time',
          },
          admin,
        ),
      );

      expect(updated).toMatchObject({ status: 409 });
    });
  });

  describe('promoting with an outdated evaluation', () => {
    const execute = (decision?: 'NOT_PROMOTE') =>
      app.get(PromotionExecutionService).execute(
        {
          periodId,
          iesId: IES_ID,
          ...(decision && {
            decisions: [{ beneficiaryId: ACTIVE_ID, decision }],
          }),
        },
        admin,
      );
    const evaluate = () =>
      app
        .get(PromotionEvaluationsService)
        .evaluate({ periodId, iesId: IES_ID }, admin);
    const reopen = () =>
      app.get(PeriodLifecycleService).reopen(
        periodId,
        {
          reason: 'Fix a grade',
          gradeDeadline: new Date(`${year}-10-15T05:00:00Z`),
          endDate: new Date(`${year}-09-30T05:00:00Z`),
        },
        admin,
      );
    const promotions = async () =>
      (
        await db.query(
          `SELECT 1 FROM ${SCHEMA}.promotions WHERE period_id = $1`,
          [periodId],
        )
      ).rowCount;

    async function closeAndEvaluate(): Promise<void> {
      await closePeriod();
      await app.get(PromotionEventsListener).waitForPending();
    }

    async function correctGrade(grade: number): Promise<void> {
      await reopen();
      await returnSheet();
      await closeSheet((await sheetOf(ACTIVE_ID)).id, grade);
    }

    it('answers 409 until it is evaluated again when a grade changed', async () => {
      await closeAndEvaluate();
      await correctGrade(2);
      // The evaluation of the second closure fails and the old one remains.
      vi.spyOn(app.get(PromotionEvaluationRunner), 'run').mockRejectedValueOnce(
        new Error('Connection lost'),
      );
      await closeAndEvaluate();

      await expect(execute()).rejects.toThrow('evaluate again');
      expect(await promotions()).toBe(0);

      await evaluate();
      await expect(execute()).resolves.toMatchObject({ notPromotedCount: 1 });
    });

    it('answers 409 when the grade changes after the checks', async () => {
      await closeAndEvaluate();
      const context = app.get(PromotionContextService);
      const runInIes = context.runInIes.bind(context);
      vi.spyOn(context, 'runInIes').mockImplementationOnce(
        async (iesId, work) => {
          await correctGrade(2);
          await db.query(
            `UPDATE public.academic_periods SET status = 'CLOSED' WHERE id = $1`,
            [periodId],
          );
          return runInIes(iesId, work);
        },
      );

      await expect(execute()).rejects.toThrow('evaluate again');
      expect(await promotions()).toBe(0);
    });

    it('answers 409 when the period is reopened after the checks', async () => {
      await closeAndEvaluate();
      const context = app.get(PromotionContextService);
      const runInIes = context.runInIes.bind(context);
      vi.spyOn(context, 'runInIes').mockImplementationOnce(
        async (iesId, work) => {
          await reopen();
          return runInIes(iesId, work);
        },
      );

      await expect(execute()).rejects.toThrow('must be CLOSED');
      expect(await promotions()).toBe(0);
    });

    it('makes the reopening of the period wait for the promotion', async () => {
      await closeAndEvaluate();
      let reopened = false;

      const { reached, release } = pauseNextTransaction();
      const executed = settle(execute());
      await Promise.race([reached, executed]);
      const reopening = settle(reopen()).then((result) => {
        reopened = true;
        return result;
      });
      await Promise.race([reopening, waitForLockWaiter()]);
      expect(reopened).toBe(false);
      release();

      expect(await executed).toMatchObject({ promotedCount: 1 });
      expect(await reopening).toMatchObject({ status: 'OPEN' });
    });

    it('answers 409 when the student stops being ACTIVE after the checks', async () => {
      await closeAndEvaluate();
      vi.spyOn(
        app.get(StudentPromotionService),
        'savedResult',
      ).mockImplementationOnce(async () => {
        await setStatus(ACTIVE_ID, 'SUSPENDED');
        return null;
      });

      await expect(execute()).rejects.toThrow('evaluate again');
      expect(await promotions()).toBe(0);
    });

    it('does not approve an exception while the student is held back', async () => {
      await closeSheetAgain(2);
      await closeAndEvaluate();
      const { evaluations } = await evaluate();
      const evaluationId = evaluations[0]?.evaluation.id ?? '';
      const exceptions = app.get(PromotionExceptionsService);
      const { exception } = await exceptions.request(
        { evaluationId, reason: 'Hospitalization' },
        operator,
      );

      const [held, approved] = await race(
        () => execute('NOT_PROMOTE'),
        () => exceptions.approve(exception.id, { comment: 'Yes' }, admin),
      );

      expect(held).toMatchObject({ notPromotedCount: 1 });
      expect(approved).toMatchObject({ status: 409 });
    });

    async function closeSheetAgain(grade: number): Promise<void> {
      await returnSheet();
      await closeSheet((await sheetOf(ACTIVE_ID)).id, grade);
    }
  });

  describe('with a single connection in the pool', () => {
    let single: INestApplicationContext;

    beforeAll(async () => {
      single = await createApp({ DB_POOL_MAX: '1' });
    });

    afterAll(async () => {
      await single?.close();
    });

    it('registers, corrects and changes the status of a beneficiary', async () => {
      const created = await single.get(BeneficiaryRegistrationService).create(
        {
          fullName: 'Single Connection',
          documentNumber: '900900900',
          email: 'single@example.com',
          phone: '3001112233',
          sex: 'NOT_REPORTED',
          originSchool: 'School',
          iesId: IES_ID,
          programId: PROGRAM_ID,
          currentSemester: 1,
          admissionDate: '2026-02-01',
          cohortYear: 2026,
        },
        operator,
      );
      // Its listener opened the sheet with the same single connection.
      expect(await sheetOf(created.id)).toMatchObject({ status: 'OPEN' });

      await expect(
        single
          .get(BeneficiaryUpdateService)
          .update(created.id, { phone: '3009998877' }, operator),
      ).resolves.toMatchObject({ phone: '3009998877' });
      await expect(
        single.get(BeneficiaryStatusService).updateStatus(
          created.id,
          {
            status: BeneficiaryStatus.SUSPENDED,
            cause: BeneficiaryStatusCause.SUSPENSION,
            reason: 'Asked for a pause',
            effectiveDate: '2026-03-01',
          },
          admin,
        ),
      ).resolves.toMatchObject({ status: 'SUSPENDED' });
      expect(await sheetOf(created.id)).toMatchObject({ status: 'CLOSED' });
    });

    it('grades, closes, evaluates and promotes', async () => {
      const nextPeriodId = await createPeriod();
      const { id } = await sheetOf(ACTIVE_ID);
      const workflow = single.get(TrackingWorkflowService);
      await workflow.returnForCorrection(id, { reason: 'Review' }, admin);
      const { rows } = await db.query<{ id: string }>(
        `SELECT id FROM ${SCHEMA}.cutoff_grades WHERE tracking_record_id = $1 LIMIT 1`,
        [id],
      );
      await single
        .get(TrackingCutoffGradesService)
        .correctCutoffGrade(
          id,
          rows[0]?.id ?? '',
          { grade: 4.5, correctionReason: 'Typing error' },
          operator,
        );
      await single
        .get(TrackingMetricsService)
        .updateMetrics(id, { observations: 'Reviewed' }, operator);
      await workflow.requestClosure(id, operator);
      await workflow.close(id, admin);
      await single
        .get(PeriodLifecycleService)
        .close(periodId, { reason: 'End' }, admin);
      await single.get(PromotionEventsListener).waitForPending();

      // Opened without the event that creates the sheets: the promotion does.
      await db.query(
        `UPDATE public.academic_periods SET status = 'OPEN' WHERE id = $1`,
        [nextPeriodId],
      );

      await expect(
        single
          .get(PromotionExecutionService)
          .execute(
            { periodId, iesId: IES_ID, targetPeriodId: nextPeriodId },
            admin,
          ),
      ).resolves.toMatchObject({
        promotedCount: 1,
        nextTrackingRecordsCreatedCount: 1,
      });
    });
  });
});
