import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { PromotionDao } from '../../../src/modules/promotions/dao/promotion.dao.js';
import { ImprovementService } from '../../../src/modules/promotions/services/improvement.service.js';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import {
  ConflictException,
  type INestApplicationContext,
  NotFoundException,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { memoryAdapter } from 'better-auth/adapters/memory';
import pg from 'pg';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  BeneficiaryStatus,
  EnglishMode,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  RuleOperator,
} from '../../../src/common/enums/index.js';
import { CommonModule } from '../../../src/common/common.module.js';
import { PrismaModule } from '../../../src/database/prisma.module.js';
import { AcademicPeriodsModule } from '../../../src/modules/academic-periods/academic-periods.module.js';
import { AcademicPeriodsService } from '../../../src/modules/academic-periods/services/academic-periods.service.js';
import { PeriodLifecycleService } from '../../../src/modules/academic-periods/services/period-lifecycle.service.js';
import { AcademicTrackingModule } from '../../../src/modules/academic-tracking/academic-tracking.module.js';
import { TrackingEventsListener } from '../../../src/modules/academic-tracking/listeners/tracking-events.listener.js';
import { TrackingConsolidatedService } from '../../../src/modules/academic-tracking/services/tracking-consolidated.service.js';
import { TrackingCutoffGradesService } from '../../../src/modules/academic-tracking/services/tracking-cutoff-grades.service.js';
import { TrackingMetricsService } from '../../../src/modules/academic-tracking/services/tracking-metrics.service.js';
import { TrackingWorkflowService } from '../../../src/modules/academic-tracking/services/tracking-workflow.service.js';
import { AuditModule } from '../../../src/modules/audit/audit.module.js';
import type { AuthConfig } from '../../../src/modules/auth/config/auth.config.js';
import { createBetterAuth } from '../../../src/modules/auth/config/better-auth.config.js';
import { PasswordResetHooks } from '../../../src/modules/auth/config/password-reset-hooks.js';
import { AuthModule } from '../../../src/modules/auth/index.js';
import { BeneficiariesModule } from '../../../src/modules/beneficiaries/beneficiaries.module.js';
import { GradingModelsModule } from '../../../src/modules/grading-models/grading-models.module.js';
import { GRADING_MODEL_TEMPLATES } from '../../../src/modules/grading-models/rules/grading-model-templates.js';
import { GradingModelAssignmentsService } from '../../../src/modules/grading-models/services/grading-model-assignments.service.js';
import { GradingModelPublicationService } from '../../../src/modules/grading-models/services/grading-model-publication.service.js';
import { GradingModelsService } from '../../../src/modules/grading-models/services/grading-models.service.js';
import { IesModule } from '../../../src/modules/ies/ies.module.js';
import { MailModule } from '../../../src/modules/mail/mail.module.js';
import { ProgramsModule } from '../../../src/modules/programs/programs.module.js';
import { PromotionsModule } from '../../../src/modules/promotions/promotions.module.js';
import { PromotionEventsListener } from '../../../src/modules/promotions/listeners/promotion-events.listener.js';
import { PromotionEvaluationsService } from '../../../src/modules/promotions/services/promotion-evaluations.service.js';
import { PromotionExceptionsService } from '../../../src/modules/promotions/services/promotion-exceptions.service.js';
import { PromotionExecutionService } from '../../../src/modules/promotions/services/promotion-execution.service.js';
import { StudentPromotionService } from '../../../src/modules/promotions/services/student-promotion.service.js';
import { SelfReportsModule } from '../../../src/modules/self-reports/self-reports.module.js';
import { RiskEngine } from '../../../src/modules/risk/services/risk-engine.service.js';
import { RiskOverviewModule } from '../../../src/modules/risk/risk-overview.module.js';
import { RiskOverviewService } from '../../../src/modules/risk/services/risk-overview.service.js';
import { RiskService } from '../../../src/modules/risk/services/risk.service.js';
import { PromotionRiskEvaluator } from '../../../src/common/ports/promotion-risk-evaluator.js';
import { adminUser, operatorOf } from '../../helpers/users.js';
import {
  BEFORE_2027_PERIODS,
  startClockAt,
  stopClock,
} from '../../helpers/program-clock.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const PRISMA_CLI = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);
const SETUP_TIMEOUT = 300_000;

const IES_ID = 'ies-promo-int';
const IES_SCHEMA = 'ies_promo_int';
const PROGRAM_ID = 'prog-promo-int';
const BEN_ADVANCE_ID = 'ben-promo-advance';
const BEN_GRAD_ID = 'ben-promo-grad';
const BEN_EXCEPTION_ID = 'ben-promo-exception';

describe('Promotions on Postgres (integration)', () => {
  let container: StartedTestContainer;
  let databaseUrl: string;
  let db: pg.Pool;
  let app: INestApplicationContext;

  let periods: AcademicPeriodsService;
  let lifecycle: PeriodLifecycleService;
  let gradingModels: GradingModelsService;
  let publication: GradingModelPublicationService;
  let assignments: GradingModelAssignmentsService;
  let trackingListener: TrackingEventsListener;
  let consolidatedTracking: TrackingConsolidatedService;
  let cutoffs: TrackingCutoffGradesService;
  let metrics: TrackingMetricsService;
  let workflow: TrackingWorkflowService;
  let promotionListener: PromotionEventsListener;
  let evaluations: PromotionEvaluationsService;
  let exceptions: PromotionExceptionsService;
  let execution: PromotionExecutionService;

  const admin = { ...adminUser, id: randomUUID() };
  const operator = { ...operatorOf(IES_ID), id: randomUUID() };

  function run(args: string[]): void {
    execFileSync(process.execPath, args, {
      cwd: ROOT,
      stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
    });
  }

  beforeAll(async () => {
    startClockAt(BEFORE_2027_PERIODS);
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
       VALUES ($1, 'Promo Int IES', '888000111-1', $2, 'DRAFT', now())`,
      [IES_ID, IES_SCHEMA],
    );
    await db.query(
      `INSERT INTO public.programs (id, ies_id, name, duration_semesters, schedule, updated_at)
       VALUES ($1, $2, 'Systems Engineering', 4, 'DAY', now())`,
      [PROGRAM_ID, IES_ID],
    );
    await db.query(
      `INSERT INTO public."user"
         (id, name, email, "emailVerified", role, "iesId", status, "createdAt", "updatedAt")
       VALUES
         ($1, 'Promo Admin', 'promo-admin@example.com', true, 'ADMIN', null, 'ACTIVE', now(), now()),
         ($2, 'Promo Operator', 'promo-op@example.com', true, 'IES_OPERATOR', $3, 'ACTIVE', now(), now())`,
      [admin.id, operator.id, IES_ID],
    );

    run(['scripts/migrate-tenants.ts']);

    await db.query(
      `INSERT INTO ${IES_SCHEMA}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, updated_at)
       VALUES
         ($1, 'Advance Student', 'PRM-INT-1', 'adv@example.com', '3001112233', 'School A', $4, 2, '2026-02-01', 2026, 'ACTIVE', now()),
         ($2, 'Graduating Student', 'PRM-INT-2', 'grad@example.com', '3001112244', 'School B', $4, 4, '2024-02-01', 2024, 'ACTIVE', now()),
         ($3, 'Exception Student', 'PRM-INT-3', 'exc@example.com', '3001112255', 'School C', $4, 1, '2026-02-01', 2026, 'ACTIVE', now())`,
      [BEN_ADVANCE_ID, BEN_GRAD_ID, BEN_EXCEPTION_ID, PROGRAM_ID],
    );

    const authConfig: AuthConfig = {
      baseURL: 'http://localhost:3003',
      secret: randomBytes(32).toString('hex'),
      databaseUrl,
      trustedOrigins: ['http://localhost:3003'],
      jwtIssuer: 'http://localhost:3003',
      jwtAudience: 'http://localhost:3003',
    };
    const hooks = new PasswordResetHooks();
    const auth = createBetterAuth(
      authConfig,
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

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [() => ({ NODE_ENV: 'test', DATABASE_URL: databaseUrl })],
        }),
        PrismaModule,
        CommonModule,
        MailModule,
        AuditModule,
        AuthModule.forRoot({
          config: authConfig,
          auth,
          passwordResetHooks: hooks,
        }),
        IesModule,
        ProgramsModule,
        AcademicPeriodsModule,
        GradingModelsModule,
        AcademicTrackingModule,
        BeneficiariesModule,
        SelfReportsModule,
        PromotionsModule,
        RiskOverviewModule,
      ],
    }).compile();

    app = await moduleRef.init();
    periods = app.get(AcademicPeriodsService);
    lifecycle = app.get(PeriodLifecycleService);
    gradingModels = app.get(GradingModelsService);
    publication = app.get(GradingModelPublicationService);
    assignments = app.get(GradingModelAssignmentsService);
    trackingListener = app.get(TrackingEventsListener);
    consolidatedTracking = app.get(TrackingConsolidatedService);
    cutoffs = app.get(TrackingCutoffGradesService);
    metrics = app.get(TrackingMetricsService);
    workflow = app.get(TrackingWorkflowService);
    promotionListener = app.get(PromotionEventsListener);
    evaluations = app.get(PromotionEvaluationsService);
    exceptions = app.get(PromotionExceptionsService);
    execution = app.get(PromotionExecutionService);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    stopClock();
    await app?.close();
    await db?.end();
    await container?.stop();
  });

  it('persists promotion evaluations on period close, enforces tenant CHECK constraints, promotes and graduates, and logs audit rows', async () => {
    const period1 = await periods.create(
      {
        code: 'PRM-INT-2027-1',
        startDate: new Date('2027-01-15T05:00:00Z'),
        endDate: new Date('2027-06-30T23:59:59-05:00'),
        gradeDeadline: new Date('2027-07-15T23:59:59-05:00'),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );

    const period2 = await periods.create(
      {
        code: 'PRM-INT-2027-2',
        startDate: new Date('2027-08-01T05:00:00Z'),
        endDate: new Date('2027-12-15T23:59:59-05:00'),
        gradeDeadline: new Date('2027-12-20T23:59:59-05:00'),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );

    const m1 = GRADING_MODEL_TEMPLATES.find((item) => item.key === 'M1');
    if (!m1) throw new Error('M1 template missing');
    const createdModel = await gradingModels.create(
      {
        ...structuredClone(m1.body),
        code: 'PRM_INT_M1',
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
    const published = await publication.publish(createdModel.version.id, admin);
    await assignments.assign(
      IES_ID,
      {
        versionId: published.version.id,
        fromPeriodId: period1.id,
        programId: null,
        reason: 'Integration test assignment',
      },
      admin,
    );

    await lifecycle.open(period1.id, admin);
    await trackingListener.waitForPending();

    const records = await consolidatedTracking.findAll(
      { periodId: period1.id, page: 1, limit: 10 },
      operator,
    );
    expect(records.data).toHaveLength(3);

    for (const item of records.data) {
      const passing = item.record.beneficiaryId !== BEN_EXCEPTION_ID;
      for (const comp of item.components) {
        await cutoffs.upsertCutoffGrade(
          item.record.id,
          {
            componentId: comp.id,
            grade: passing ? 4.2 : 2.1,
            gradedOn: '2027-03-10',
            notGraded: false,
            submit: true,
            ...(passing ? {} : { observations: 'Requires recovery support.' }),
          },
          operator,
        );
      }
      await metrics.updateMetrics(
        item.record.id,
        { observations: 'Complete semester tracking.' },
        operator,
      );
      await workflow.requestClosure(item.record.id, operator);
      await workflow.close(item.record.id, admin);
    }

    // Close period 1 -> PromotionEventsListener computes evaluations automatically.
    await lifecycle.close(
      period1.id,
      { reason: 'End of academic period.' },
      admin,
    );
    await promotionListener.waitForPending();

    const evalPage = await evaluations.findAll(
      { periodId: period1.id, page: 1, limit: 10 },
      operator,
    );
    expect(evalPage.data).toHaveLength(3);

    const advEval = evalPage.data.find(
      (item) => item.evaluation.beneficiaryId === BEN_ADVANCE_ID,
    );
    const exceptionEval = evalPage.data.find(
      (item) => item.evaluation.beneficiaryId === BEN_EXCEPTION_ID,
    );
    expect(exceptionEval?.evaluation.computedClassification).toBe(
      PromotionClassification.NOT_ELIGIBLE,
    );

    const exceptionItem = await exceptions.request(
      {
        evaluationId: exceptionEval!.evaluation.id,
        reason: 'Hospitalization documented by welfare office.',
      },
      operator,
    );
    const approvedException = await exceptions.approve(
      exceptionItem.exception.id,
      { comment: 'Approved by committee.' },
      admin,
    );
    expect(approvedException.exception.status).toBe(
      PromotionExceptionStatus.APPROVED,
    );

    // A semester corrected after the evaluation stops the whole execution.
    const setSemester = (semester: number) =>
      db.query(
        `UPDATE ${IES_SCHEMA}.beneficiaries SET current_semester = $2 WHERE id = $1`,
        [BEN_ADVANCE_ID, semester],
      );
    const executeAll = () =>
      execution.execute({ periodId: period1.id, iesId: IES_ID }, admin);
    const promotionCount = async () =>
      (await db.query(`SELECT 1 FROM ${IES_SCHEMA}.promotions`)).rowCount;

    await setSemester(3);
    await expect(executeAll()).rejects.toThrow('evaluate again');
    expect(await promotionCount()).toBe(0);
    await setSemester(2);

    // Also when it changes between the checks and the transaction.
    vi.spyOn(
      app.get(StudentPromotionService),
      'savedResult',
    ).mockImplementationOnce(async () => {
      await setSemester(3);
      return null;
    });
    await expect(executeAll()).rejects.toThrow('evaluate again');
    expect(await promotionCount()).toBe(0);
    await setSemester(2);

    // The same for the program.
    await db.query(
      `INSERT INTO public.programs (id, ies_id, name, duration_semesters, schedule, updated_at)
       VALUES ('prm-other', $1, 'Design', 4, 'DAY', now())`,
      [IES_ID],
    );
    const setProgram = (from: string, to: string) =>
      db.query(
        `UPDATE ${IES_SCHEMA}.beneficiaries SET program_id = $2 WHERE program_id = $1`,
        [from, to],
      );
    vi.spyOn(
      app.get(StudentPromotionService),
      'savedResult',
    ).mockImplementationOnce(async () => {
      await setProgram(PROGRAM_ID, 'prm-other');
      return null;
    });
    await expect(executeAll()).rejects.toThrow('program');
    expect(await promotionCount()).toBe(0);
    await setProgram('prm-other', PROGRAM_ID);

    // Execute bulk promotion in period 1 (period 2 still SCHEDULED).
    const execResult = await execution.execute(
      { periodId: period1.id, iesId: IES_ID },
      admin,
    );
    expect(execResult.executedCount).toBe(3);
    expect(execResult.promotedCount).toBe(2);
    expect(execResult.exceptionApprovedCount).toBe(1);
    expect(execResult.graduatedCount).toBe(1);
    expect(execResult.nextTrackingRecordsCreatedCount).toBe(0);

    // Verify Postgres public.v_promotions consolidated view & beneficiary rows.
    const promoList = await execution.findAll(
      { periodId: period1.id, page: 1, limit: 10 },
      admin,
    );
    expect(promoList.data).toHaveLength(3);
    const advPromo = promoList.data.find(
      (p) => p.promotion.beneficiaryId === BEN_ADVANCE_ID,
    );
    expect(advPromo?.promotion.previousSemester).toBe(2);
    expect(advPromo?.promotion.newSemester).toBe(3);
    expect(advPromo?.promotion.result).toBe(PromotionResult.PROMOTED);

    const gradPromo = promoList.data.find(
      (p) => p.promotion.beneficiaryId === BEN_GRAD_ID,
    );
    expect(gradPromo?.beneficiaryStatus).toBe(BeneficiaryStatus.GRADUATED);
    expect(gradPromo?.graduated).toBe(true);

    // Verify Postgres CHECK constraint rejects unreasoned rejection on new insert directly.
    await expect(
      db.query(
        `INSERT INTO ${IES_SCHEMA}.promotion_exceptions
           (id, evaluation_id, beneficiary_id, period_id, reason, status, requested_by_id, reviewed_by_id, reviewed_at, updated_at)
         VALUES ($1, $2, $3, $4, 'Test', 'REJECTED', $5, $5, now(), now())`,
        [
          randomUUID(),
          advEval!.evaluation.id,
          BEN_ADVANCE_ID,
          period2.id,
          operator.id,
        ],
      ),
    ).rejects.toMatchObject({ code: '23514' });

    // Verify opening period 2 generates tracking records only for non-graduated active students.
    await lifecycle.open(period2.id, admin);
    await trackingListener.waitForPending();
    const period2Records = await consolidatedTracking.findAll(
      { periodId: period2.id, page: 1, limit: 10 },
      operator,
    );
    expect(period2Records.data).toHaveLength(2);

    const held = await app.get(TenantTransactionRunner).run(IES_ID, (tx) =>
      app.get(PromotionDao).createPromotionInIes(
        IES_ID,
        {
          beneficiaryId: BEN_ADVANCE_ID,
          periodId: period2.id,
          trackingRecordId: null,
          previousSemester: 3,
          newSemester: 3,
          result: PromotionResult.NOT_PROMOTED,
          evaluatedRules: [],
          notes: null,
          registeredById: operator.id,
          approvedById: null,
        },
        tx,
      ),
    );
    expect(
      await app.get(ImprovementService).read(held.id, operator),
    ).toMatchObject({
      id: held.id,
      status: 'OPEN',
      alertId: held.id,
      semester: 3,
      assigneeId: operator.id,
    });

    // Duplicate single execution triggers 409 Conflict cleanly.
    await expect(
      execution.execute(
        {
          periodId: period1.id,
          iesId: IES_ID,
          beneficiaryIds: [BEN_ADVANCE_ID],
        },
        admin,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('assesses and alerts a student not promoted in an already closed period', async () => {
    const { rows: updated } = await db.query<{ period_id: string }>(
      `UPDATE ${IES_SCHEMA}.promotions SET result = 'NOT_PROMOTED', new_semester = previous_semester
       WHERE beneficiary_id = $1 RETURNING period_id`,
      [BEN_EXCEPTION_ID],
    );
    const periodId = updated[0]?.period_id ?? '';

    await app.get(TenantTransactionRunner).run(IES_ID, (tx) =>
      app.get(PromotionRiskEvaluator).evaluatePromotionRisk(
        {
          iesId: IES_ID,
          beneficiaryId: BEN_EXCEPTION_ID,
          periodId,
          promotionId: 'promotion',
          trackingRecordId: null,
          result: PromotionResult.NOT_PROMOTED,
          previousSemester: 1,
          newSemester: 1,
        },
        tx,
      ),
    );

    const { rows } = await db.query(
      `SELECT a.status::text, a.reason, r.level::text, r.period_id
       FROM ${IES_SCHEMA}.alerts a
       JOIN ${IES_SCHEMA}.risk_assessments r ON r.id = a.risk_assessment_id
       WHERE a.beneficiary_id = $1 AND a.alert_type = 'RISK_ESCALATION'
         AND a.status = 'OPEN'`,
      [BEN_EXCEPTION_ID],
    );
    expect(rows).toEqual([
      {
        status: 'OPEN',
        level: 'HIGH',
        reason: 'Overall risk is HIGH. Beneficiary was not promoted.',
        period_id: periodId,
      },
    ]);
  });

  it('keeps an alert a person closed until a new critical reason appears', async () => {
    const { rows: promotions } = await db.query<{ period_id: string }>(
      `SELECT period_id FROM ${IES_SCHEMA}.promotions
       WHERE beneficiary_id = $1 AND result = 'NOT_PROMOTED'`,
      [BEN_EXCEPTION_ID],
    );
    const target = {
      iesId: IES_ID,
      beneficiaryId: BEN_EXCEPTION_ID,
      periodId: promotions[0]?.period_id ?? '',
    };
    await db.query(
      `UPDATE ${IES_SCHEMA}.alerts
       SET status = 'CLOSED', closed_at = now(), closing_reason = 'Handled'
       WHERE beneficiary_id = $1 AND status = 'OPEN'`,
      [BEN_EXCEPTION_ID],
    );
    await db.query(
      `INSERT INTO public.self_report_forms (id, version, questions)
       VALUES ('promo-form', 1, '[]')`,
    );
    const report = (id: string, window: string, trend: string) =>
      db.query(
        `INSERT INTO ${IES_SCHEMA}.self_reports
           (id, beneficiary_id, period_id, form_id, window_name, trend)
         VALUES ($1, $2, $3, 'promo-form', $4, $5)`,
        [id, BEN_EXCEPTION_ID, target.periodId, window, trend],
      );
    const openReasons = async () => {
      const { rows } = await db.query<{ reason: string }>(
        `SELECT reason FROM ${IES_SCHEMA}.alerts
         WHERE beneficiary_id = $1 AND status = 'OPEN'`,
        [BEN_EXCEPTION_ID],
      );
      return rows.map((row) => row.reason);
    };
    const engine = app.get(RiskEngine);

    // A new assessment with the same reasons does not reopen it.
    await report('promo-neutral', 'March', 'NEUTRAL');
    await engine.recalculateClosed(target);
    expect(await openReasons()).toEqual([]);

    await report('promo-on-alert', 'June', 'ON_ALERT');
    await engine.recalculateClosed(target);
    expect(await openReasons()).toEqual([
      'Overall risk is HIGH. Self-report is ON_ALERT. Beneficiary was not promoted.',
    ]);
  });

  it('keeps one alert and its history while the risk escalates', async () => {
    const beneficiaryId = 'ben-promo-history';
    await db.query(
      `INSERT INTO ${IES_SCHEMA}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, updated_at)
       VALUES ($1, 'History Student', 'PRM-INT-4', 'hist@example.com', '3001112266', 'School D', $2, 1, '2026-02-01', 2026, 'ACTIVE', now())`,
      [beneficiaryId, PROGRAM_ID],
    );
    const { rows: periodRows } = await db.query<{ id: string }>(
      `SELECT id FROM public.academic_periods WHERE code = 'PRM-INT-2027-1'`,
    );
    const periodId = periodRows[0]?.id ?? '';
    await db.query(
      `INSERT INTO public.self_report_forms (id, version, questions)
       VALUES ('promo-form', 1, '[]') ON CONFLICT DO NOTHING`,
    );
    const report = (window: string, trend: string) =>
      db.query(
        `INSERT INTO ${IES_SCHEMA}.self_reports
           (id, beneficiary_id, period_id, form_id, window_name, trend)
         VALUES ($1, $2, $3, 'promo-form', $4, $5)`,
        [randomUUID(), beneficiaryId, periodId, window, trend],
      );
    const alerts = async () => {
      const { rows } = await db.query<{ id: string; pending: boolean }>(
        `SELECT id, notified_at IS NULL AS pending FROM ${IES_SCHEMA}.alerts
         WHERE beneficiary_id = $1`,
        [beneficiaryId],
      );
      return rows;
    };
    const engine = app.get(RiskEngine);
    const target = { iesId: IES_ID, beneficiaryId, periodId };

    await report('March', 'NEUTRAL');
    await engine.recalculateClosed(target);
    const [opened] = await alerts();
    expect(opened?.pending).toBe(true);
    await db.query(
      `UPDATE ${IES_SCHEMA}.alerts SET notified_at = now() WHERE id = $1`,
      [opened?.id],
    );

    await report('June', 'ON_ALERT');
    await engine.recalculateClosed(target);

    expect(await alerts()).toEqual([{ id: opened?.id, pending: true }]);
    const overview = app.get(RiskOverviewService);
    const page = { page: 1, limit: 20 };
    const history = await overview.history(opened?.id ?? '', page, operator);
    expect(history.data.map((entry) => entry.level)).toEqual([
      'MODERATE',
      'HIGH',
    ]);
    const outsider = operatorOf('another-ies');
    await expect(
      overview.history(opened?.id ?? '', page, outsider),
    ).rejects.toThrow(NotFoundException);
    await expect(
      app.get(RiskService).current(beneficiaryId, periodId, outsider),
    ).rejects.toThrow(NotFoundException);

    await overview.close(opened?.id ?? '', 'Interview held', operator);
    const closed = await overview.history(opened?.id ?? '', page, operator);
    expect(closed.data.at(-1)).toMatchObject({
      level: 'HIGH',
      reason: 'Interview held',
    });
  });

  it('blocks the closure with open records and promotes a large IES in batches', async () => {
    const total = 350;
    const { rows: versions } = await db.query<{ id: string }>(
      `SELECT v.id FROM public.grading_model_versions v
         JOIN public.grading_models m ON m.id = v.grading_model_id
        WHERE m.code = 'PRM_INT_M1' AND v.status = 'PUBLISHED'`,
    );
    const period = await periods.create(
      {
        code: 'PRM-INT-2028-1',
        startDate: new Date('2028-01-15T05:00:00Z'),
        endDate: new Date('2028-06-30T23:59:59-05:00'),
        gradeDeadline: new Date('2028-07-15T23:59:59-05:00'),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );
    await db.query(
      `UPDATE ${IES_SCHEMA}.beneficiaries
          SET status = 'SUSPENDED', status_cause = 'SUSPENSION'
        WHERE status = 'ACTIVE'`,
    );
    await db.query(
      `INSERT INTO ${IES_SCHEMA}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, updated_at)
       SELECT 'bulk-' || g, 'Bulk ' || g, 'BULK' || g, 'bulk' || g || '@example.com', '3001112233', 'School', $1, 1, '2026-02-01', 2026, 'ACTIVE', now()
         FROM generate_series(1, $2::int) g`,
      [PROGRAM_ID, total],
    );
    await lifecycle.open(period.id, admin);
    await trackingListener.waitForPending();
    await db.query(
      `INSERT INTO ${IES_SCHEMA}.cutoff_grades
         (id, tracking_record_id, component_id, grade, status, registered_by_id, submitted_at, updated_at)
       SELECT gen_random_uuid(), r.id, c.id, 4.2, 'SUBMITTED', $3, now(), now()
         FROM ${IES_SCHEMA}.tracking_records r
         JOIN public.grading_model_components c ON c.version_id = $2
        WHERE r.period_id = $1`,
      [period.id, versions[0]?.id, admin.id],
    );
    const closeRecords = (condition: string) =>
      db.query(
        `UPDATE ${IES_SCHEMA}.tracking_records
            SET status = 'CLOSED', closed_at = now(), final_grade = 4.2,
                normalized_grade = 84, academic_status = 'PASSED'
          WHERE period_id = $1 AND version_id = $2 AND ${condition}`,
        [period.id, versions[0]?.id],
      );

    await closeRecords("beneficiary_id <> 'bulk-1'");
    await expect(
      lifecycle.close(period.id, { reason: 'Too soon' }, admin),
    ).rejects.toThrow('1 active student(s)');
    expect((await periods.findOne(period.id)).status).toBe('OPEN');

    // Without the view nothing can be counted: that is not "nothing pending".
    await db.query('DROP VIEW public.v_tracking_records');
    await expect(
      lifecycle.close(period.id, { reason: 'No view' }, admin),
    ).rejects.toThrow('temporarily unavailable');
    expect((await periods.findOne(period.id)).status).toBe('OPEN');
    await db.query('SELECT public.bdv_refresh_consolidated_views()');

    await closeRecords("beneficiary_id = 'bulk-1'");
    // One registered in time and one after the grade deadline, without sheet.
    await db.query(
      `INSERT INTO ${IES_SCHEMA}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, created_at, updated_at)
       SELECT id, id, id, id || '@example.com', '3001112233', 'School', $1, 1, '2028-02-01', 2028, 'ACTIVE', created, now()
         FROM (VALUES ('no-sheet', now()), ('late', TIMESTAMP '2028-08-01')) AS s(id, created)`,
      [PROGRAM_ID],
    );
    await expect(
      lifecycle.close(period.id, { reason: 'Without sheet' }, admin),
    ).rejects.toThrow('1 active student(s)');
    const suspend = (id: string) =>
      db.query(
        `UPDATE ${IES_SCHEMA}.beneficiaries
            SET status = 'SUSPENDED', status_cause = 'SUSPENSION' WHERE id = $1`,
        [id],
      );
    await suspend('no-sheet');
    await lifecycle.close(period.id, { reason: 'End of term' }, admin);
    await suspend('late');
    // The closure evaluates in the background: asking at the same moment, or
    // twice, must not collide on the same rows.
    const now = { periodId: period.id, iesId: IES_ID };
    await Promise.all([
      evaluations.evaluate(now, admin),
      evaluations.evaluate(now, admin),
    ]);
    await promotionListener.waitForPending();
    // Active again after the closure: has no record and was never evaluated.
    await db.query(
      `UPDATE ${IES_SCHEMA}.beneficiaries SET status = 'ACTIVE', status_cause = NULL
        WHERE id = $1`,
      [BEN_ADVANCE_ID],
    );

    const bulk = { periodId: period.id, iesId: IES_ID };
    const result = await execution.execute(bulk, admin);
    expect(result).toMatchObject({
      executedCount: total,
      promotedCount: total,
      notPromotedCount: 0,
      skippedPendingTrackingCount: 1,
    });
    expect(result.promotions).toHaveLength(total);

    // Another closed period, evaluated when the student was in semester 1.
    const otherPeriodId = randomUUID();
    await db.query(
      `INSERT INTO public.academic_periods
         (id, code, start_date, end_date, grade_deadline, status, updated_at)
       VALUES ($1, 'PRM-INT-2028-2', '2028-08-01', '2028-12-15', '2028-12-20', 'CLOSED', now())`,
      [otherPeriodId],
    );
    await db.query(
      `INSERT INTO ${IES_SCHEMA}.promotion_evaluations
       SELECT (jsonb_populate_record(e, jsonb_build_object(
                'id', gen_random_uuid(), 'period_id', $1::text, 'tracking_record_id', NULL))).*
         FROM ${IES_SCHEMA}.promotion_evaluations e
        WHERE beneficiary_id = 'bulk-2' AND period_id = $2`,
      [otherPeriodId, period.id],
    );
    const holdInOtherPeriod = () =>
      execution.execute(
        {
          periodId: otherPeriodId,
          iesId: IES_ID,
          beneficiaryIds: ['bulk-2'],
          decisions: [{ beneficiaryId: 'bulk-2', decision: 'NOT_PROMOTE' }],
        },
        admin,
      );
    await expect(holdInOtherPeriod()).rejects.toThrow('evaluate again');
    // Evaluated again, it takes the current semester and does not lower it.
    await evaluations.evaluate(
      { periodId: otherPeriodId, iesId: IES_ID },
      admin,
    );
    expect((await holdInOtherPeriod()).promotions[0]?.promotion).toMatchObject({
      previousSemester: 2,
      newSemester: 2,
    });

    // A reopened period gets no new sheets, so the lack of one does not block.
    await lifecycle.reopen(
      period.id,
      {
        reason: 'Fix a grade',
        gradeDeadline: new Date('2029-01-15T05:00:00Z'),
      },
      admin,
    );
    await db.query(
      `UPDATE ${IES_SCHEMA}.beneficiaries
          SET status = 'ACTIVE', status_cause = NULL WHERE id = 'no-sheet'`,
    );
    await lifecycle.close(period.id, { reason: 'Fixed' }, admin);
    await promotionListener.waitForPending();
    await suspend('no-sheet');

    // Running it again does not promote anyone twice.
    await expect(execution.execute(bulk, admin)).resolves.toMatchObject({
      executedCount: 0,
      skippedAlreadyPromotedCount: total,
      skippedPendingTrackingCount: 1,
    });

    // A run that stopped halfway is repeated with the same decisions.
    const decided = (decision: 'PROMOTE' | 'NOT_PROMOTE') =>
      execution.execute(
        { ...bulk, decisions: [{ beneficiaryId: 'bulk-1', decision }] },
        admin,
      );
    await expect(decided('PROMOTE')).resolves.toMatchObject({
      executedCount: 0,
      skippedAlreadyPromotedCount: total,
    });
    await expect(decided('NOT_PROMOTE')).rejects.toThrow('already been');

    // Someone who graduated in the first run does not make the retry fail.
    await db.query(
      `UPDATE ${IES_SCHEMA}.beneficiaries
          SET status = 'GRADUATED', status_cause = 'GRADUATION'
        WHERE id = 'bulk-4'`,
    );
    await expect(
      execution.execute(
        { ...bulk, beneficiaryIds: ['bulk-4', 'bulk-5'] },
        admin,
      ),
    ).resolves.toMatchObject({ skippedAlreadyPromotedCount: 2 });

    // The evaluation of another program does not decide who graduates.
    await db.query(
      `INSERT INTO public.programs (id, ies_id, name, duration_semesters, schedule, updated_at)
       VALUES ('prm-long', $1, 'Medicine', 12, 'DAY', now())`,
      [IES_ID],
    );
    await db.query(
      `UPDATE ${IES_SCHEMA}.beneficiaries SET program_id = 'prm-long'
        WHERE id = 'bulk-3'`,
    );
    const afterTheChange = () =>
      execution.execute(
        {
          periodId: otherPeriodId,
          iesId: IES_ID,
          beneficiaryIds: ['bulk-3'],
          decisions: [{ beneficiaryId: 'bulk-3', decision: 'NOT_PROMOTE' }],
        },
        admin,
      );
    await expect(afterTheChange()).rejects.toThrow('program');
    await evaluations.evaluate(
      { periodId: otherPeriodId, iesId: IES_ID },
      admin,
    );
    await expect(afterTheChange()).resolves.toMatchObject({
      executedCount: 1,
    });
  }, 90_000);
});
