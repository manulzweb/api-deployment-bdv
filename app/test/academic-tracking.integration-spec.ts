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
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AcademicStatus,
  CutoffGradeStatus,
  TrackingRecordStatus,
} from '../src/common/enums/index.js';
import { CommonModule } from '../src/common/common.module.js';
import { TenantTransactionRunner } from '../src/common/ports/tenant-transaction-runner.js';
import { PrismaModule } from '../src/database/prisma.module.js';
import { AcademicPeriodsModule } from '../src/modules/academic-periods/academic-periods.module.js';
import { AcademicPeriodsService } from '../src/modules/academic-periods/services/academic-periods.service.js';
import { PeriodLifecycleService } from '../src/modules/academic-periods/services/period-lifecycle.service.js';
import { AcademicTrackingModule } from '../src/modules/academic-tracking/academic-tracking.module.js';
import { TrackingRecordDao } from '../src/modules/academic-tracking/dao/tracking-record.dao.js';
import { TrackingEventsListener } from '../src/modules/academic-tracking/listeners/tracking-events.listener.js';
import { TrackingConsolidatedService } from '../src/modules/academic-tracking/services/tracking-consolidated.service.js';
import { TrackingCutoffGradesService } from '../src/modules/academic-tracking/services/tracking-cutoff-grades.service.js';
import { TrackingMetricsService } from '../src/modules/academic-tracking/services/tracking-metrics.service.js';
import { TrackingRecordsService } from '../src/modules/academic-tracking/services/tracking-records.service.js';
import { TrackingWorkflowService } from '../src/modules/academic-tracking/services/tracking-workflow.service.js';
import { AuditModule } from '../src/modules/audit/audit.module.js';
import type { AuthConfig } from '../src/modules/auth/config/auth.config.js';
import { createBetterAuth } from '../src/modules/auth/config/better-auth.config.js';
import { PasswordResetHooks } from '../src/modules/auth/config/password-reset-hooks.js';
import { AuthModule } from '../src/modules/auth/index.js';
import { GradingModelsModule } from '../src/modules/grading-models/grading-models.module.js';
import { GRADING_MODEL_TEMPLATES } from '../src/modules/grading-models/rules/grading-model-templates.js';
import { GradingModelAssignmentsService } from '../src/modules/grading-models/services/grading-model-assignments.service.js';
import { GradingModelPublicationService } from '../src/modules/grading-models/services/grading-model-publication.service.js';
import { GradingModelsService } from '../src/modules/grading-models/services/grading-models.service.js';
import { IesModule } from '../src/modules/ies/ies.module.js';
import { ProgramsModule } from '../src/modules/programs/programs.module.js';
import { adminUser, operatorOf } from './support/users.js';

const ROOT = resolve(import.meta.dirname, '..');
const PRISMA_CLI = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);
const SETUP_TIMEOUT = 300_000;

const IES_ID = 'ies-tracking-int';
const IES_SCHEMA = 'ies_tracking_int';
const PROGRAM_ID = 'prog-tracking-int';
const BEN_ACTIVE_ID = 'ben-tracking-active';
const BEN_DEFERRED_ID = 'ben-tracking-deferred';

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
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, updated_at)
       VALUES
         ($1, 'Active Student', 'INT-DOC-1', 'active@example.com', '3001112233', 'School A', $3, 2, '2026-02-01', 2026, 'ACTIVE', now()),
         ($2, 'Deferred Student', 'INT-DOC-2', 'deferred@example.com', '3001112244', 'School B', $3, 2, '2026-02-01', 2026, 'DEFERRED', now())`,
      [BEN_ACTIVE_ID, BEN_DEFERRED_ID, PROGRAM_ID],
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

  afterAll(async () => {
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
});
