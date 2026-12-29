import { RiskDao } from '../../../src/modules/risk/dao/risk.dao.js';
import { RiskService } from '../../../src/modules/risk/services/risk.service.js';
import { RiskWorker } from '../../../src/modules/risk/services/risk-worker.service.js';
import { RiskPolicyModule } from '../../../src/modules/risk/risk-policy.module.js';
import { RiskWorkerModule } from '../../../src/modules/risk/risk-worker.module.js';
import { JobQueueModule } from '../../../src/database/queue/job-queue.module.js';
import { RiskPolicyService } from '../../../src/modules/risk/services/risk-policy.service.js';
import { initialPolicy } from '../../../src/modules/risk/rules/risk-defaults.js';
import { RiskEngine } from '../../../src/modules/risk/services/risk-engine.service.js';
import { RiskOverviewModule } from '../../../src/modules/risk/risk-overview.module.js';
import { RiskOverviewService } from '../../../src/modules/risk/services/risk-overview.service.js';
import { DashboardModule } from '../../../src/modules/dashboard/dashboard.module.js';
import { DashboardService } from '../../../src/modules/dashboard/dashboard.service.js';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import {
  BadRequestException,
  ConflictException,
  type INestApplicationContext,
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
  AcademicStatus,
  CutoffGradeStatus,
  FollowUpStatus,
  RiskDimension,
  TrackingRecordStatus,
} from '../../../src/common/enums/index.js';
import { CommonModule } from '../../../src/common/common.module.js';
import { EventPublisher } from '../../../src/common/ports/event-publisher.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { PrismaModule } from '../../../src/database/prisma.module.js';
import { AcademicPeriodsModule } from '../../../src/modules/academic-periods/academic-periods.module.js';
import { AcademicPeriodsService } from '../../../src/modules/academic-periods/services/academic-periods.service.js';
import { PeriodLifecycleService } from '../../../src/modules/academic-periods/services/period-lifecycle.service.js';
import { AcademicTrackingModule } from '../../../src/modules/academic-tracking/academic-tracking.module.js';
import { TrackingRecordDao } from '../../../src/modules/academic-tracking/dao/tracking-record.dao.js';
import { PrismaTrackingRecordDao } from '../../../src/modules/academic-tracking/dao/prisma-tracking-record.dao.js';
import { TrackingSweep } from '../../../src/modules/academic-tracking/services/tracking-sweep.service.js';
import { TrackingSweepModule } from '../../../src/modules/academic-tracking/tracking-sweep.module.js';
import { TrackingEventsListener } from '../../../src/modules/academic-tracking/listeners/tracking-events.listener.js';
import { TrackingConsolidatedService } from '../../../src/modules/academic-tracking/services/tracking-consolidated.service.js';
import { TrackingCutoffGradesService } from '../../../src/modules/academic-tracking/services/tracking-cutoff-grades.service.js';
import { TrackingMetricsService } from '../../../src/modules/academic-tracking/services/tracking-metrics.service.js';
import { TrackingRecordsService } from '../../../src/modules/academic-tracking/services/tracking-records.service.js';
import { TrackingWorkflowService } from '../../../src/modules/academic-tracking/services/tracking-workflow.service.js';
import {
  BENEFICIARY_REGISTERED_EVENT,
  BENEFICIARY_STATUS_CHANGED_EVENT,
} from '../../../src/modules/beneficiaries/beneficiaries.types.js';
import { AuditModule } from '../../../src/modules/audit/audit.module.js';
import type { AuthConfig } from '../../../src/modules/auth/config/auth.config.js';
import { createBetterAuth } from '../../../src/modules/auth/config/better-auth.config.js';
import { PasswordResetHooks } from '../../../src/modules/auth/config/password-reset-hooks.js';
import { AuthModule } from '../../../src/modules/auth/index.js';
import { GradingModelsModule } from '../../../src/modules/grading-models/grading-models.module.js';
import { GRADING_MODEL_TEMPLATES } from '../../../src/modules/grading-models/rules/grading-model-templates.js';
import { GradingModelAssignmentsService } from '../../../src/modules/grading-models/services/grading-model-assignments.service.js';
import { GradingModelPublicationService } from '../../../src/modules/grading-models/services/grading-model-publication.service.js';
import { GradingModelsService } from '../../../src/modules/grading-models/services/grading-models.service.js';
import { IesModule } from '../../../src/modules/ies/ies.module.js';
import { ProgramsModule } from '../../../src/modules/programs/programs.module.js';
import type { AuthUser } from '../../../src/common/decorators/index.js';
import { adminUser, operatorOf, studentOf } from '../../helpers/users.js';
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

const IES_ID = 'ies-tracking-int';
const IES_SCHEMA = 'ies_tracking_int';
const PROGRAM_ID = 'prog-tracking-int';
const BEN_ACTIVE_ID = 'ben-tracking-active';
const BEN_FROZEN_ID = 'ben-tracking-deferred';

describe('Academic tracking on Postgres (integration)', () => {
  let container: StartedTestContainer;
  let databaseUrl: string;
  let db: pg.Pool;
  let app: INestApplicationContext;
  let tracking: TrackingRecordsService;
  let cutoffs: TrackingCutoffGradesService;
  let metrics: TrackingMetricsService;
  let workflow: TrackingWorkflowService;
  let consolidated: TrackingConsolidatedService;
  let listener: TrackingEventsListener;
  let trackingDao: TrackingRecordDao;
  let transactions: TenantTransactionRunner;
  let periods: AcademicPeriodsService;
  let lifecycle: PeriodLifecycleService;
  let gradingModels: GradingModelsService;
  let publication: GradingModelPublicationService;
  let assignments: GradingModelAssignmentsService;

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
       VALUES ($1, 'Integration IES', '999000111-1', $2, 'DRAFT', now())`,
      [IES_ID, IES_SCHEMA],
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
         ($1, 'Int Admin', 'int-admin@example.com', true, 'ADMIN', null, 'ACTIVE', now(), now()),
         ($2, 'Int Operator', 'int-op@example.com', true, 'IES_OPERATOR', $3, 'ACTIVE', now(), now())`,
      [admin.id, operator.id, IES_ID],
    );

    run(['scripts/migrate-tenants.ts']);

    await db.query(
      `INSERT INTO ${IES_SCHEMA}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, status_cause, updated_at)
       VALUES
         ($1, 'Active Student', 'INT-DOC-1', 'active@example.com', '3001112233', 'School A', $3, 2, '2026-02-01', 2026, 'ACTIVE', NULL, now()),
         ($2, 'Deferred Student', 'INT-DOC-2', 'deferred@example.com', '3001112244', 'School B', $3, 2, '2026-02-01', 2026, 'SUSPENDED', 'DEFERRAL', now())`,
      [BEN_ACTIVE_ID, BEN_FROZEN_ID, PROGRAM_ID],
    );

    const authConfig: AuthConfig = {
      baseURL: 'http://localhost:3002',
      secret: randomBytes(32).toString('hex'),
      databaseUrl,
      trustedOrigins: ['http://localhost:3002'],
      jwtIssuer: 'http://localhost:3002',
      jwtAudience: 'http://localhost:3002',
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
          load: [() => ({ DATABASE_URL: databaseUrl })],
        }),
        PrismaModule,
        CommonModule,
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
        DashboardModule,
        RiskPolicyModule,
        JobQueueModule,
        RiskWorkerModule,
        TrackingSweepModule,
        RiskOverviewModule,
      ],
    }).compile();

    app = await moduleRef.init();
    tracking = app.get(TrackingRecordsService);
    cutoffs = app.get(TrackingCutoffGradesService);
    metrics = app.get(TrackingMetricsService);
    workflow = app.get(TrackingWorkflowService);
    consolidated = app.get(TrackingConsolidatedService);
    listener = app.get(TrackingEventsListener);
    trackingDao = app.get(TrackingRecordDao);
    transactions = app.get(TenantTransactionRunner);
    periods = app.get(AcademicPeriodsService);
    lifecycle = app.get(PeriodLifecycleService);
    gradingModels = app.get(GradingModelsService);
    publication = app.get(GradingModelPublicationService);
    assignments = app.get(GradingModelAssignmentsService);
  }, SETUP_TIMEOUT);

  /** Runs the pending evaluations here, as the worker does from the queue. */
  async function evaluatePendingRisk() {
    for (const job of await app.get(RiskDao).pending()) {
      await app
        .get(RiskWorker)
        .evaluate(job)
        .catch(() => undefined);
    }
  }

  afterAll(async () => {
    stopClock();
    await app?.close();
    await db?.end();
    await container?.stop();
  });

  it('generates batch records on academic-period.opened with audit logs, enforces Postgres triggers, returns history and translates P0001 to 409', async () => {
    const period = await periods.create(
      {
        code: 'INT-2027-1',
        startDate: new Date('2027-01-15T05:00:00Z'),
        endDate: new Date('2027-06-30T23:59:59-05:00'),
        gradeDeadline: new Date('2027-07-15T23:59:59-05:00'),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );

    const m1Template = GRADING_MODEL_TEMPLATES.find(
      (item) => item.key === 'M1',
    );
    if (!m1Template) throw new Error('M1 template missing');
    const createdModel = await gradingModels.create(
      {
        ...structuredClone(m1Template.body),
        components: m1Template.body.components.map((component, index) => ({
          ...component,
          required: index !== 2,
        })),
        code: 'INT_M1_3',
        tracksAttendance: true,
        minAttendancePct: 80,
        tracksFailedSubjects: true,
        maxFailedSubjects: 1,
        englishMode: 'EXTRACURRICULAR' as never,
        englishPassingGrade: 3.5,
      },
      admin,
    );
    const published = await publication.publish(createdModel.version.id, admin);
    await assignments.assign(
      IES_ID,
      {
        versionId: published.version.id,
        fromPeriodId: period.id,
        programId: null,
        reason: 'Integration test assignment',
      },
      admin,
    );

    await lifecycle.open(period.id, admin);
    await listener.waitForPending();

    const page = await consolidated.findAll(
      { periodId: period.id, page: 1, limit: 20 },
      operator,
    );
    expect(page.meta.total).toBe(1);
    const recordId = page.data[0].record.id;
    const [cut1, cut2, cut3] = published.version.components;

    const c1 = await cutoffs.upsertCutoffGrade(
      recordId,
      {
        componentId: cut1.id,
        grade: 4.5,
        gradedOn: '2027-02-20',
        notGraded: false,
        submit: true,
      },
      operator,
    );
    expect(c1.cutoffGrade?.status).toBe(CutoffGradeStatus.SUBMITTED);

    const firstCutoffId = c1.cutoffGrade?.id ?? '';
    const corrected = await cutoffs.correctCutoffGrade(
      recordId,
      firstCutoffId,
      { grade: 4.7, correctionReason: 'Lab grade adjustment' },
      operator,
    );
    expect(corrected.cutoffGrade?.grade).toBe(4.7);

    const history = await tracking.getCutoffHistory(
      recordId,
      firstCutoffId,
      operator,
    );
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({
      changedByName: 'Int Operator',
      reason: 'Lab grade adjustment',
      previousValue: expect.objectContaining({ grade: 4.5 }),
      newValue: expect.objectContaining({ grade: 4.7 }),
    });

    // Saving a draft changes neither the estimate nor the risk.
    await evaluatePendingRisk();
    const riskRows = async () => {
      const { rows } = await db.query(
        `SELECT (SELECT count(*) FROM ${IES_SCHEMA}.risk_assessments) AS assessments,
                (SELECT count(*) FROM ${IES_SCHEMA}.alerts) AS alerts`,
      );
      return rows;
    };
    const before = await riskRows();
    const estimate = (await tracking.findOne(recordId, operator)).record
      .estimatedGrade;
    const draft = await cutoffs.upsertCutoffGrade(
      recordId,
      { componentId: cut2.id, grade: 0.5, notGraded: false, submit: false },
      operator,
    );
    expect(draft.detail.record.estimatedGrade).toBe(estimate);
    await evaluatePendingRisk();
    expect(await riskRows()).toEqual(before);

    const c2 = await cutoffs.upsertCutoffGrade(
      recordId,
      {
        componentId: cut2.id,
        grade: 2.2,
        gradedOn: '2027-04-10',
        notGraded: false,
        observations: 'Academic mentoring started',
        submit: true,
      },
      operator,
    );
    expect(c2.warnings[0]?.code).toBe('SHARP_GRADE_DROP');
    expect(c2.detail.record.finalGrade).toBeNull();
    expect(cut3.required).toBe(false);
    await expect(workflow.requestClosure(recordId, operator)).rejects.toThrow(
      ConflictException,
    );

    await metrics.updateMetrics(
      recordId,
      {
        attendancePct: 92,
        failedSubjects: 0,
        englishRecord: { applies: true, grade: 4.1, languageLevel: 'B1' },
      },
      operator,
    );

    const c3 = await cutoffs.upsertCutoffGrade(
      recordId,
      {
        componentId: cut3.id,
        grade: 4.0,
        gradedOn: '2027-05-30',
        notGraded: false,
        submit: true,
      },
      operator,
    );
    // Exact 4.7 × 30% + 2.2 × 30% + 4.0 × 40% = 3.67, without rounding.
    expect(c3.detail.record.finalGrade).toBe(3.67);
    expect(c3.detail.record.normalizedGrade).toBe(73.4);
    expect(c3.detail.record.academicStatus).toBe(AcademicStatus.PASSED);

    const target = {
      iesId: IES_ID,
      beneficiaryId: BEN_ACTIVE_ID,
      periodId: period.id,
    };
    const engine = app.get(RiskEngine);
    const snapshot = await engine.recalculate(target);
    expect(snapshot).toHaveLength(5);
    expect(snapshot).toContainEqual(
      expect.objectContaining({ dimension: 'OVERALL', level: 'MODERATE' }),
    );
    const fresh = await engine.recalculate(target);
    const risk = app.get(RiskService);
    const manual = await risk.recalculate(
      BEN_ACTIVE_ID,
      period.id,
      'Review student risk',
      operator,
    );
    expect(manual).toHaveLength(5);
    const riskHistory = await risk.history(
      BEN_ACTIVE_ID,
      {
        page: 1,
        limit: 1,
        periodId: period.id,
        dimension: RiskDimension.OVERALL,
      },
      operator,
    );
    expect(riskHistory.data[0]).toMatchObject({
      dimension: 'OVERALL',
      level: 'MODERATE',
      score: 66.67,
    });
    expect(riskHistory.meta.total).toBeGreaterThanOrEqual(1);
    // CONDONATION would tell the student that a plan was rejected (HU-15).
    const student: AuthUser = {
      ...studentOf(IES_ID),
      scope: { type: 'STUDENT', studentId: BEN_ACTIVE_ID, iesId: IES_ID },
    };
    const query = { page: 1, limit: 100, periodId: period.id };
    const every = await risk.history(BEN_ACTIVE_ID, query, operator);
    const seen = await risk.history(BEN_ACTIVE_ID, query, student);
    const visible = every.data.filter(
      ({ dimension }) => dimension !== RiskDimension.CONDONATION,
    );
    expect(visible.length).toBeLessThan(every.data.length);
    expect(seen.data.map(({ id }) => id)).toEqual(visible.map(({ id }) => id));
    expect(seen.meta.total).toBe(visible.length);
    expect(fresh?.map((row) => row.id).sort()).toEqual(
      snapshot?.map((row) => row.id).sort(),
    );

    await db.query(
      `INSERT INTO ${IES_SCHEMA}.wellbeing_indicators (id, tracking_record_id, dimension, indicator, value, updated_at)
       VALUES ('wellbeing-test', $1, 'WELLBEING', 'EMOTIONAL_SOCIAL', 'LOW', now())`,
      [recordId],
    );
    const riskDao = app.get(RiskDao);
    const [leased] = await riskDao.pending();
    expect(leased).toMatchObject(target);
    await db.query(
      `UPDATE ${IES_SCHEMA}.wellbeing_indicators SET value='1' WHERE id='wellbeing-test'`,
    );
    await engine.process(leased);
    const pending = await db.query(
      'SELECT revision FROM public.risk_jobs WHERE ies_id=$1 AND beneficiary_id=$2 AND period_id=$3',
      [IES_ID, BEN_ACTIVE_ID, period.id],
    );
    expect(pending.rows).toHaveLength(1);
    expect(pending.rows[0].revision).not.toBe(leased.revision);
    await evaluatePendingRisk();
    const dashboard = app.get(DashboardService);
    const high = await dashboard.analytics({ periodId: period.id }, operator);
    expect(high.risk.high).toBe(1);
    expect(high.byInstitution[0].highRisk).toBe(1);
    expect(high.byProgram).toEqual([
      expect.objectContaining({
        programId: PROGRAM_ID,
        name: 'Systems Engineering',
        beneficiaries: 2,
        highRisk: 1,
        pendingTracking: expect.any(Number),
      }),
    ]);

    const overview = app.get(RiskOverviewService);
    const firstPage = { page: 1, limit: 20 };
    const students = await overview.students(
      { ...firstPage, periodId: period.id },
      operator,
    );
    // The deferred student is not listed.
    expect(students.meta.total).toBe(1);
    expect(students.data[0]).toMatchObject({
      beneficiaryId: BEN_ACTIVE_ID,
      level: 'HIGH',
      dimensions: { OVERALL: 'HIGH', WELLBEING: 'HIGH' },
    });
    const unassessed = await overview.students(
      { ...firstPage, periodId: 'without-assessments' },
      operator,
    );
    expect(unassessed.data).toMatchObject([
      { beneficiaryId: BEN_ACTIVE_ID, level: 'NO_DATA', dimensions: {} },
    ]);
    const onlyHigh = await overview.students(
      { ...firstPage, level: students.data[0].level },
      admin,
    );
    expect(onlyHigh.data.map((row) => row.beneficiaryId)).toEqual([
      BEN_ACTIVE_ID,
    ]);

    const openAlerts = { ...firstPage, status: FollowUpStatus.OPEN };
    const [alert] = (await overview.alerts(openAlerts, operator)).data;
    expect(alert).toMatchObject({
      beneficiaryId: BEN_ACTIVE_ID,
      iesId: IES_ID,
      alertType: 'RISK_ESCALATION',
    });
    await overview.close(alert.id, 'Interview held', operator);
    await expect(
      overview.close(alert.id, 'Interview held', operator),
    ).rejects.toThrow(ConflictException);
    // The risk is still elevated: recalculating must not reopen the alert.
    await db.query(
      `UPDATE ${IES_SCHEMA}.wellbeing_indicators SET value='LOW' WHERE id='wellbeing-test'`,
    );
    await evaluatePendingRisk();
    expect((await overview.alerts(openAlerts, admin)).meta.total).toBe(0);
    const closedAlerts = await overview.alerts(
      { ...firstPage, status: FollowUpStatus.CLOSED },
      admin,
    );
    expect(closedAlerts.data[0]).toMatchObject({
      closingReason: 'Interview held',
    });
    await db.query(
      `UPDATE ${IES_SCHEMA}.wellbeing_indicators SET value='HIGH' WHERE id='wellbeing-test'`,
    );
    await evaluatePendingRisk();
    const improved = await dashboard.analytics(
      { periodId: period.id },
      operator,
    );
    expect(improved.risk.high).toBe(0);
    expect(improved.byInstitution[0].highRisk).toBe(0);
    expect(improved.byProgram[0].highRisk).toBe(0);
    expect(
      (await engine.recalculate(target))?.find((r) => r.dimension === 'OVERALL')
        ?.trend,
      // Compared with the previous cutoff, not with the last recalculation.
    ).toBe('STABLE');

    const policies = app.get(RiskPolicyService);
    const policy = {
      ...initialPolicy,
      rules: [
        {
          dimension: 'ACADEMIC',
          indicator: 'normalized_grade',
          operator: '<',
          value: 60,
          level: 'HIGH',
        },
      ],
    };
    // A job that gave up must run again once the rules change.
    await db.query(
      `INSERT INTO public.risk_jobs
         (ies_id, beneficiary_id, period_id, attempts, failed_at, last_error)
       VALUES ($1, $2, $3, 5, now(), 'broken source')`,
      [IES_ID, BEN_ACTIVE_ID, period.id],
    );
    await policies.configure(IES_ID, policy, 'Test IES override');
    const { rows: requeued } = await db.query(
      `SELECT attempts, failed_at, last_error FROM public.risk_jobs
        WHERE ies_id=$1 AND beneficiary_id=$2 AND period_id=$3`,
      [IES_ID, BEN_ACTIVE_ID, period.id],
    );
    expect(requeued).toEqual([
      { attempts: 0, failed_at: null, last_error: null },
    ]);
    await evaluatePendingRisk();
    const reassessed = await dashboard.analytics(
      { periodId: period.id },
      operator,
    );
    expect(reassessed.risk.byLevel.MINIMAL).toBe(1);
    const alerts = await db.query(
      `SELECT status FROM ${IES_SCHEMA}.alerts WHERE beneficiary_id=$1 AND alert_type='RISK_ESCALATION'`,
      [BEN_ACTIVE_ID],
    );
    expect(alerts.rows).toEqual([{ status: 'CLOSED' }]);
    expect((await policies.read(IES_ID)).local).toEqual(policy);
    await db.query(
      `INSERT INTO public.self_report_forms (id,version,questions) VALUES ('risk-form',1,'[]')`,
    );
    await db.query(
      `INSERT INTO ${IES_SCHEMA}.self_reports
      (id,beneficiary_id,period_id,form_id,window_name,trend)
      VALUES ('risk-report',$1,$2,'risk-form','March','ON_ALERT')`,
      [BEN_ACTIVE_ID, period.id],
    );
    await evaluatePendingRisk();
    const reported = await dashboard.analytics(
      { periodId: period.id },
      operator,
    );
    expect(reported.risk.byDimension.WELLBEING.HIGH).toBe(1);
    expect(reported.risk.high).toBe(1);
    await db.query(
      `INSERT INTO ${IES_SCHEMA}.condonation_plans
      (id,beneficiary_id,period_id,modality,year,description,duration_value,duration_unit,
       start_date,end_date,status,review_notes,created_by_id,updated_at)
       VALUES ('risk-plan',$1,$2,'Service',2027,'Support',20,'HOURS',
       '2027-02-10','2027-03-10','REJECTED','Missing documentation',$3,now())`,
      [BEN_ACTIVE_ID, period.id, operator.id],
    );
    await evaluatePendingRisk();
    const rejected = await dashboard.analytics(
      { periodId: period.id },
      operator,
    );
    expect(rejected.risk.byDimension.CONDONATION.HIGH).toBe(1);
    expect(rejected.risk.high).toBe(1);
    // It recovered after the closure and climbed again: a new alert.
    expect((await overview.alerts(openAlerts, admin)).meta.total).toBe(1);
    await workflow.requestClosure(recordId, operator);
    const closed = await workflow.close(recordId, admin);
    expect(closed.record.status).toBe(TrackingRecordStatus.CLOSED);

    // Direct DB write violating Postgres trigger bdv_tracking_record_valid (P0001) translates to 409 ConflictException.
    await expect(
      transactions.run(IES_ID, (tx) =>
        trackingDao.updateStatus(
          IES_ID,
          recordId,
          { status: TrackingRecordStatus.OPEN },
          tx,
        ),
      ),
    ).rejects.toThrow(ConflictException);

    const returned = await workflow.returnForCorrection(
      recordId,
      { reason: 'Verify English certificate' },
      admin,
    );
    expect(returned.record.status).toBe(
      TrackingRecordStatus.CORRECTION_PENDING,
    );

    await workflow.requestClosure(recordId, operator);
    const closedAgain = await workflow.close(recordId, admin);
    expect(closedAgain.record.status).toBe(TrackingRecordStatus.CLOSED);

    const consolidatedPage = await consolidated.findAll(
      { periodId: period.id, search: 'Active', page: 1, limit: 20 },
      admin,
    );
    expect(consolidatedPage.data).toHaveLength(1);
    expect(consolidatedPage.meta.total).toBe(1);
    expect(consolidatedPage.data[0].cutoffGrades).toHaveLength(3);
    expect(consolidatedPage.data[0].englishRecord?.passed).toBe(true);

    const { rows: auditRows } = await db.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM public.audit_logs WHERE student_id = $1`,
      [BEN_ACTIVE_ID],
    );
    // Includes batch CREATE + cutoff creates/correction + metrics + English + status changes.
    expect(Number(auditRows[0]?.count)).toBeGreaterThanOrEqual(9);

    // A submission immediately before period closure must not be lost.
    await db.query(
      `UPDATE ${IES_SCHEMA}.self_reports SET trend='VERY_POSITIVE' WHERE id='risk-report'`,
    );
    await lifecycle.close(period.id, { reason: 'End of term' }, admin);
    expect(await engine.recalculate(target)).toBeNull();
    await evaluatePendingRisk();
    const final = await dashboard.analytics({ periodId: period.id }, operator);
    expect(final.risk.byDimension.WELLBEING.MINIMAL).toBe(1);
    expect(await risk.current(BEN_ACTIVE_ID, period.id, operator)).toHaveLength(
      5,
    );
    await expect(
      risk.recalculate(BEN_ACTIVE_ID, period.id, 'After closure', operator),
    ).rejects.toThrow(ConflictException);
    expect(await engine.recalculate(target)).toBeNull();
  });

  it('supports M3 PROGRESS models, rejects projections above scaleMax and enforces increasing progressPct', async () => {
    const progPeriod = await periods.create(
      {
        code: 'INT-2027-2',
        startDate: new Date('2027-07-15T05:00:00Z'),
        endDate: new Date('2027-12-15T23:59:59-05:00'),
        gradeDeadline: new Date('2027-12-20T23:59:59-05:00'),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );

    const m3Template = GRADING_MODEL_TEMPLATES.find(
      (item) => item.key === 'M3',
    );
    if (!m3Template) throw new Error('M3 template missing');
    const createdModel = await gradingModels.create(
      { ...structuredClone(m3Template.body), code: 'INT_M3_PROG' },
      admin,
    );
    const published = await publication.publish(createdModel.version.id, admin);
    await assignments.assign(
      IES_ID,
      {
        versionId: published.version.id,
        fromPeriodId: progPeriod.id,
        programId: PROGRAM_ID,
        reason: 'Program override with M3',
      },
      admin,
    );

    await lifecycle.open(progPeriod.id, admin);
    await listener.waitForPending();
    const detail = await tracking.findForPeriod(
      BEN_ACTIVE_ID,
      progPeriod.id,
      operator,
    );
    expect(detail.record.versionId).toBe(published.version.id);

    const [cut1, cut2, cut3] = published.version.components;
    // Projection 3.8 / 0.60 = 6.33 > scaleMax (5) -> 400.
    await expect(
      cutoffs.upsertCutoffGrade(
        detail.record.id,
        {
          componentId: cut1.id,
          cumulativeGrade: 3.8,
          progressPct: 60,
          gradedOn: '2027-09-10',
          notGraded: false,
          submit: true,
        },
        operator,
      ),
    ).rejects.toThrow(BadRequestException);

    await cutoffs.upsertCutoffGrade(
      detail.record.id,
      {
        componentId: cut1.id,
        cumulativeGrade: 2.1,
        progressPct: 50,
        gradedOn: '2027-09-10',
        notGraded: false,
        submit: true,
      },
      operator,
    );

    // Same or lower progressPct must be rejected.
    await expect(
      cutoffs.upsertCutoffGrade(
        detail.record.id,
        {
          componentId: cut2.id,
          cumulativeGrade: 3.0,
          progressPct: 50,
          gradedOn: '2027-11-10',
          notGraded: false,
          submit: true,
        },
        operator,
      ),
    ).rejects.toThrow(ConflictException);

    await cutoffs.upsertCutoffGrade(
      detail.record.id,
      {
        componentId: cut2.id,
        cumulativeGrade: 3.2,
        progressPct: 80,
        gradedOn: '2027-11-10',
        notGraded: false,
        submit: true,
      },
      operator,
    );

    const third = await cutoffs.upsertCutoffGrade(
      detail.record.id,
      {
        componentId: cut3.id,
        cumulativeGrade: 3.6,
        progressPct: 100,
        gradedOn: '2027-11-25',
        notGraded: false,
        submit: true,
      },
      operator,
    );
    expect(third.detail.record.estimatedGrade).toBe(3.6);
    expect(third.detail.record.finalGrade).toBe(3.6);

    await db.query(
      `INSERT INTO ${IES_SCHEMA}.wellbeing_indicators (id, tracking_record_id, dimension, indicator, value, updated_at)
       VALUES ('life-test', $1, 'LIFE_PROJECT', 'ACTION_PLAN', 'LOW', now())`,
      [detail.record.id],
    );
    await db.query(
      `INSERT INTO public.period_ies_configs (id, period_id, ies_id, closed, closed_at, updated_at)
       VALUES ('close-ies-risk', $1, $2, true, now(), now())
       ON CONFLICT (period_id, ies_id) DO UPDATE SET closed=true, closed_at=now()`,
      [progPeriod.id, IES_ID],
    );
    // Leave an alert of the earlier period open, as a closed period would.
    await db.query(
      `UPDATE ${IES_SCHEMA}.alerts SET status='OPEN', closed_at=NULL, closing_reason=NULL
       WHERE closing_reason='Overall risk decreased.'`,
    );
    await evaluatePendingRisk();
    const final = await app
      .get(DashboardService)
      .analytics({ periodId: progPeriod.id }, operator);
    expect(final.risk.byDimension.LIFE_PROJECT.HIGH).toBe(1);
    // The alert left open by the closed period gives way to the new one.
    const { rows: alerts } = await db.query(
      `SELECT a.status::text, a.closing_reason, r.period_id
       FROM ${IES_SCHEMA}.alerts a
       JOIN ${IES_SCHEMA}.risk_assessments r ON r.id = a.risk_assessment_id
       WHERE a.beneficiary_id = $1 AND a.alert_type = 'RISK_ESCALATION'
         AND (a.status = 'OPEN' OR a.closing_reason = 'Superseded by a later period.')`,
      [BEN_ACTIVE_ID],
    );
    expect(alerts).toHaveLength(2);
    expect(alerts).toContainEqual(
      expect.objectContaining({ status: 'OPEN', period_id: progPeriod.id }),
    );
    expect(alerts).toContainEqual(
      expect.objectContaining({
        status: 'CLOSED',
        closing_reason: 'Superseded by a later period.',
      }),
    );
    expect(
      await app.get(RiskEngine).recalculate({
        periodId: progPeriod.id,
        iesId: IES_ID,
        beneficiaryId: BEN_ACTIVE_ID,
      }),
    ).toBeNull();
  });

  it('parks a job after five failed attempts and backs off in between', async () => {
    const riskDao = app.get(RiskDao);
    const engine = app.get(RiskEngine);
    const job = [IES_ID, BEN_FROZEN_ID, 'period-broken'];
    const where = 'ies_id=$1 AND beneficiary_id=$2 AND period_id=$3';
    await db.query('DELETE FROM public.risk_jobs');
    await db.query(
      `INSERT INTO public.risk_jobs (ies_id, beneficiary_id, period_id)
       VALUES ($1, $2, $3)`,
      job,
    );
    const broken = vi
      .spyOn(engine, 'process')
      .mockRejectedValue(new Error('broken source'));
    try {
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        await db.query(
          `UPDATE public.risk_jobs SET available_at=now() WHERE ${where}`,
          job,
        );
        await evaluatePendingRisk();
        const { rows } = await db.query(
          `SELECT attempts, failed_at IS NOT NULL AS failed, last_error,
             round(extract(epoch FROM available_at-now())/60)::int AS minutes
           FROM public.risk_jobs WHERE ${where}`,
          job,
        );
        expect(rows).toEqual([
          {
            attempts: attempt,
            failed: attempt === 5,
            last_error: expect.stringContaining('broken source'),
            minutes: 2 ** (attempt - 1),
          },
        ]);
      }
      await db.query(
        `UPDATE public.risk_jobs SET available_at=now() WHERE ${where}`,
        job,
      );
      expect(await riskDao.pending()).toEqual([]);
    } finally {
      broken.mockRestore();
    }
  });

  it('serializes concurrent writes on the same tracking record via SELECT ... FOR UPDATE without lost updates', async () => {
    const concPeriod = await periods.create(
      {
        code: 'INT-2028-1',
        startDate: new Date('2028-01-15T05:00:00Z'),
        endDate: new Date('2028-06-30T23:59:59-05:00'),
        gradeDeadline: new Date('2028-07-15T23:59:59-05:00'),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );

    const avgTemplate = GRADING_MODEL_TEMPLATES.find(
      (item) => item.key === 'AVERAGE',
    );
    if (!avgTemplate) throw new Error('AVERAGE template missing');
    const createdModel = await gradingModels.create(
      {
        ...structuredClone(avgTemplate.body),
        code: 'INT_AVG_CONC',
        tracksAttendance: true,
        minAttendancePct: 80,
        components: [
          { name: 'Grade 1', weightPct: null, required: true },
          { name: 'Grade 2', weightPct: null, required: true },
        ],
      },
      admin,
    );
    const published = await publication.publish(createdModel.version.id, admin);
    await assignments.assign(
      IES_ID,
      {
        versionId: published.version.id,
        fromPeriodId: concPeriod.id,
        programId: PROGRAM_ID,
        reason: 'Concurrent test assignment',
      },
      admin,
    );

    await lifecycle.open(concPeriod.id, admin);
    await listener.waitForPending();
    const detail = await tracking.findForPeriod(
      BEN_ACTIVE_ID,
      concPeriod.id,
      operator,
    );
    const [g1, g2] = published.version.components;

    await Promise.all([
      cutoffs.upsertCutoffGrade(
        detail.record.id,
        { componentId: g1.id, grade: 4.0, notGraded: false, submit: true },
        operator,
      ),
      cutoffs.upsertCutoffGrade(
        detail.record.id,
        { componentId: g2.id, grade: 4.6, notGraded: false, submit: true },
        operator,
      ),
      metrics.updateMetrics(detail.record.id, { attendancePct: 95 }, operator),
    ]);

    const reloaded = await tracking.findOne(detail.record.id, operator);
    expect(reloaded.cutoffGrades).toHaveLength(2);
    expect(reloaded.record.finalGrade).toBe(4.3);
    expect(reloaded.record.academicStatus).toBe(AcademicStatus.PASSED);
    expect(reloaded.record.attendancePct).toBe(95);

    // Concurrent requestClosure vs correctCutoffGrade must serialize safely without 500 or stale validation.
    const g1Cutoff = reloaded.cutoffGrades.find(
      (item) => item.componentId === g1.id,
    );
    if (!g1Cutoff) throw new Error('Expected g1 cutoff');
    const race = await Promise.allSettled([
      workflow.requestClosure(detail.record.id, operator),
      cutoffs.correctCutoffGrade(
        detail.record.id,
        g1Cutoff.id,
        { grade: 4.4, correctionReason: 'Concurrent grade adjustment' },
        operator,
      ),
    ]);
    const finalDetail = await tracking.findOne(detail.record.id, operator);
    expect(finalDetail.record.status).toBe(
      TrackingRecordStatus.CLOSURE_REQUESTED,
    );
    expect(
      race.filter((r) => r.status === 'fulfilled').length,
    ).toBeGreaterThanOrEqual(1);
    for (const r of race) {
      if (r.status === 'rejected') {
        expect(r.reason).toBeInstanceOf(ConflictException);
      }
    }
  });

  it('opens the sheet of a new beneficiary with the inherited model and no-information risk, and closes and resumes it with the status', async () => {
    const period = await periods.create(
      {
        code: 'INT-2029-1',
        startDate: new Date('2029-01-15T05:00:00Z'),
        endDate: new Date('2029-06-30T23:59:59-05:00'),
        gradeDeadline: new Date('2029-07-15T23:59:59-05:00'),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );
    const avgTemplate = GRADING_MODEL_TEMPLATES.find(
      (item) => item.key === 'AVERAGE',
    );
    if (!avgTemplate) throw new Error('AVERAGE template missing');
    const createdModel = await gradingModels.create(
      {
        ...structuredClone(avgTemplate.body),
        code: 'INT_AVG_STATUS',
        components: [
          { name: 'Grade 1', weightPct: null, required: true },
          { name: 'Grade 2', weightPct: null, required: true },
        ],
      },
      admin,
    );
    const published = await publication.publish(createdModel.version.id, admin);
    await assignments.assign(
      IES_ID,
      {
        versionId: published.version.id,
        fromPeriodId: period.id,
        // An earlier test assigned a model to this program, and the program
        // takes precedence over the IES.
        programId: PROGRAM_ID,
        reason: 'Status effects test assignment',
      },
      admin,
    );
    await lifecycle.open(period.id, admin);
    await listener.waitForPending();

    // Registered after the period opened: no sheet exists yet.
    const newcomerId = 'ben-tracking-newcomer';
    await db.query(
      `INSERT INTO ${IES_SCHEMA}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, status_cause, updated_at)
       VALUES ($1, 'Newcomer', 'INT-DOC-3', 'newcomer@example.com', '3001112255', 'School C', $2, 1, '2029-01-20', 2029, 'ACTIVE', NULL, now())`,
      [newcomerId, PROGRAM_ID],
    );
    const events = app.get(EventPublisher);
    const registered = {
      beneficiaryId: newcomerId,
      iesId: IES_ID,
      programId: PROGRAM_ID,
      cohortYear: 2029,
      userId: admin.id,
      occurredAt: new Date().toISOString(),
    };
    await events.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    await events.publish(BENEFICIARY_REGISTERED_EVENT, registered);

    const sheetOf = async () => {
      const { rows } = await db.query(
        `SELECT id, version_id, status, closed_at, final_grade
           FROM ${IES_SCHEMA}.tracking_records WHERE beneficiary_id = $1 AND period_id = $2`,
        [newcomerId, period.id],
      );
      return rows;
    };
    let sheets = await sheetOf();
    expect(sheets).toHaveLength(1);
    expect(sheets[0].version_id).toBe(published.version.id);

    // The sheet queues the initial assessment: "no information".
    await evaluatePendingRisk();
    const { rows: risk } = await db.query(
      `SELECT level FROM ${IES_SCHEMA}.risk_assessments
        WHERE beneficiary_id = $1 AND period_id = $2 AND dimension = 'OVERALL'`,
      [newcomerId, period.id],
    );
    expect(risk.map((row) => row.level)).toEqual(['NO_DATA']);

    // Withdrawal: the pending sheet is closed with no grade, once.
    await db.query(
      `UPDATE ${IES_SCHEMA}.beneficiaries SET status = 'WITHDRAWN', status_cause = 'WITHDRAWAL' WHERE id = $1`,
      [newcomerId],
    );
    const changed = {
      beneficiaryId: newcomerId,
      iesId: IES_ID,
      from: 'ACTIVE',
      to: 'WITHDRAWN',
      effectiveDate: '2029-03-01',
      userId: admin.id,
      occurredAt: new Date().toISOString(),
    };
    await events.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);
    await events.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);
    sheets = await sheetOf();
    expect(sheets[0].status).toBe('CLOSED');
    expect(sheets[0].closed_at).not.toBeNull();
    expect(sheets[0].final_grade).toBeNull();
    const audited = async () =>
      (
        await db.query(
          `SELECT count(*)::int AS n FROM public.audit_logs
            WHERE entity = 'tracking_records' AND entity_id = $1 AND action = 'STATUS_CHANGE'`,
          [sheets[0].id],
        )
      ).rows[0].n;
    expect(await audited()).toBe(1);

    // Back to ACTIVE (through SUSPENDED): the sheet returns for correction.
    await db.query(
      `UPDATE ${IES_SCHEMA}.beneficiaries SET status = 'ACTIVE', status_cause = NULL WHERE id = $1`,
      [newcomerId],
    );
    await events.publish(BENEFICIARY_STATUS_CHANGED_EVENT, {
      ...changed,
      from: 'SUSPENDED',
      to: 'ACTIVE',
    });
    sheets = await sheetOf();
    expect(sheets[0].status).toBe('CORRECTION_PENDING');
    expect(sheets[0].closed_at).toBeNull();
    expect(await audited()).toBe(2);
  });

  it('completes the sheets of 4000 students after the process stops halfway', async () => {
    await db.query(
      `UPDATE public.academic_periods SET status = 'CLOSED' WHERE status = 'OPEN'`,
    );
    const addStudents = (prefix: string, total: number) =>
      db.query(
        `INSERT INTO ${IES_SCHEMA}.beneficiaries
           (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, updated_at)
         SELECT $1 || n, 'Student ' || n, $1 || n, $1 || n || '@example.com', '3001112233', 'School', $2, 1, '2030-01-15', 2030, 'ACTIVE', now()
           FROM generate_series(1, $3::int) AS n`,
        [prefix, PROGRAM_ID, total],
      );
    await addStudents('bulk-', 4000);
    const period = await periods.create(
      {
        code: 'INT-2031-1',
        startDate: new Date('2031-01-15T05:00:00Z'),
        endDate: new Date('2031-06-30T23:59:59-05:00'),
        gradeDeadline: new Date('2031-07-15T23:59:59-05:00'),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );
    const sheets = async () =>
      (
        await db.query(
          `SELECT count(*)::int AS sheets,
                  (SELECT count(*)::int FROM ${IES_SCHEMA}.beneficiaries WHERE status = 'ACTIVE') AS students,
                  (SELECT count(*)::int FROM public.audit_logs a
                    WHERE a.entity = 'tracking_records' AND a.action = 'CREATE'
                      AND a.new_value->>'periodId' = $1) AS audited
             FROM ${IES_SCHEMA}.tracking_records WHERE period_id = $1`,
          [period.id],
        )
      ).rows[0];

    // The generation started by the opening saves one batch and stops.
    const create = PrismaTrackingRecordDao.prototype.createManyForPeriod;
    const stop = vi
      .spyOn(PrismaTrackingRecordDao.prototype, 'createManyForPeriod')
      .mockImplementationOnce(create)
      .mockRejectedValue(new Error('the process stopped'));
    await lifecycle.open(period.id, admin);
    await listener.waitForPending();
    stop.mockRestore();
    expect((await sheets()).sheets).toBe(200);

    // Two reviews at once complete it without repeating any sheet.
    const sweep = app.get(TrackingSweep);
    await Promise.all([sweep.generateMissing(), sweep.generateMissing()]);
    const done = await sheets();
    expect(done.students).toBeGreaterThan(4000);
    expect(done.sheets).toBe(done.students);
    expect(done.audited).toBe(done.students);

    // Whoever joins later has a sheet too. While another transaction changes
    // the student, the review neither waits for it nor creates the sheet.
    await addStudents('late-', 1);
    const other = await db.connect();
    try {
      await other.query('BEGIN');
      await other.query(
        `SELECT 1 FROM ${IES_SCHEMA}.beneficiaries WHERE id = 'late-1' FOR UPDATE`,
      );
      await sweep.generateMissing();
      expect((await sheets()).sheets).toBe(done.students);
    } finally {
      await other.query('ROLLBACK');
      other.release();
    }
    await sweep.generateMissing();
    expect((await sheets()).sheets).toBe(done.students + 1);

    // A reopened period only corrects the sheets it had.
    await db.query(
      `INSERT INTO public.audit_logs (id, user_id, user_role, action, entity, entity_id)
       VALUES (gen_random_uuid(), $1, 'ADMIN', 'PERIOD_REOPEN', 'academic_periods', $2)`,
      [admin.id, period.id],
    );
    await addStudents('after-reopening-', 1);
    await sweep.generateMissing();
    expect((await sheets()).sheets).toBe(done.students + 1);
  }, 120_000);
});
