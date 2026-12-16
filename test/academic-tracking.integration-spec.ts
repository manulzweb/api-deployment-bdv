import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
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
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AcademicStatus,
  CutoffGradeStatus,
  TrackingRecordStatus,
} from '../src/common/enums/index.js';
import { CommonModule } from '../src/common/common.module.js';
import { PrismaModule } from '../src/database/prisma.module.js';
import { AcademicPeriodsModule } from '../src/modules/academic-periods/academic-periods.module.js';
import { AcademicPeriodsService } from '../src/modules/academic-periods/services/academic-periods.service.js';
import { PeriodLifecycleService } from '../src/modules/academic-periods/services/period-lifecycle.service.js';
import { AcademicTrackingModule } from '../src/modules/academic-tracking/academic-tracking.module.js';
import { AuditModule } from '../src/modules/audit/audit.module.js';
import { TrackingConsolidatedService } from '../src/modules/academic-tracking/services/tracking-consolidated.service.js';
import { TrackingRecordsService } from '../src/modules/academic-tracking/services/tracking-records.service.js';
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
  let consolidated: TrackingConsolidatedService;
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
    consolidated = app.get(TrackingConsolidatedService);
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

  it('generates batch records on academic-period.opened, enforces Postgres triggers on cutoff corrections and closure, and queries v_tracking_records', async () => {
    const period = await periods.create(
      {
        code: 'INT-2027-1',
        startDate: new Date('2027-01-15T05:00:00Z'),
        endDate: new Date('2027-06-30T23:59:59-05:00'),
        gradeDeadline: new Date('2027-06-25T23:59:59-05:00'),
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

    // Opening the period fires academic-period.opened -> TrackingEventsListener creates records for ACTIVE only.
    await lifecycle.open(period.id, admin);

    const page = await consolidated.findAll(
      { periodId: period.id, page: 1, limit: 20 },
      operator,
    );
    expect(page.meta.total).toBe(1);
    const recordId = page.data[0].record.id;
    const [cut1, cut2, cut3] = published.version.components;

    // Submit cutoff 1 (4.5).
    const c1 = await tracking.upsertCutoffGrade(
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

    // Correct cutoff 1 (triggers 2-step reopen DRAFT -> SUBMITTED in Postgres with correction_reason).
    const corrected = await tracking.correctCutoffGrade(
      recordId,
      c1.cutoffGrade!.id,
      { grade: 4.7, correctionReason: 'Lab grade adjustment' },
      operator,
    );
    expect(corrected.cutoffGrade?.grade).toBe(4.7);
    expect(corrected.cutoffGrade?.correctionReason).toBe(
      'Lab grade adjustment',
    );

    // Submit cutoff 2 (2.2 -> drop 2.5 > 1.0 -> sharp drop warning + AT_RISK) with observations.
    const c2 = await tracking.upsertCutoffGrade(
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

    // Update extracurricular English + submit cutoff 3.
    await tracking.updateMetrics(
      recordId,
      {
        attendancePct: 92,
        failedSubjects: 0,
        englishRecord: { applies: true, grade: 4.1, languageLevel: 'B1' },
      },
      operator,
    );

    const c3 = await tracking.upsertCutoffGrade(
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
    // (4.7 * 30 + 2.2 * 30 + 4.0 * 40) / 100 = (141 + 66 + 160) / 100 = 3.67 -> rounded to 1 decimal = 3.7
    expect(c3.detail.record.finalGrade).toBe(3.7);
    expect(c3.detail.record.normalizedGrade).toBe(74);
    expect(c3.detail.record.academicStatus).toBe(AcademicStatus.PASSED);

    // Request closure -> Close -> Return for correction -> Re-close (exercises DB triggers).
    await tracking.requestClosure(recordId, operator);
    const closed = await tracking.close(recordId, admin);
    expect(closed.record.status).toBe(TrackingRecordStatus.CLOSED);

    const returned = await tracking.returnForCorrection(
      recordId,
      { reason: 'Verify English certificate' },
      admin,
    );
    expect(returned.record.status).toBe(
      TrackingRecordStatus.CORRECTION_PENDING,
    );

    await tracking.requestClosure(recordId, operator);
    const closedAgain = await tracking.close(recordId, admin);
    expect(closedAgain.record.status).toBe(TrackingRecordStatus.CLOSED);

    // Verify consolidated view & audit logs persisted in Postgres.
    const consolidatedPage = await consolidated.findAll(
      { periodId: period.id, search: 'Active', page: 1, limit: 20 },
      admin,
    );
    expect(consolidatedPage.data).toHaveLength(1);
    expect(consolidatedPage.data[0].cutoffGrades).toHaveLength(3);
    expect(consolidatedPage.data[0].englishRecord?.passed).toBe(true);

    const { rows: auditRows } = await db.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM public.audit_logs WHERE student_id = $1`,
      [BEN_ACTIVE_ID],
    );
    expect(Number(auditRows[0]?.count)).toBeGreaterThanOrEqual(8);
  });

  it('supports M3 PROGRESS models with the record opened with the period and enforces increasing progressPct in Postgres', async () => {
    const progPeriod = await periods.create(
      {
        code: 'INT-2027-2',
        startDate: new Date('2027-07-15T05:00:00Z'),
        endDate: new Date('2027-12-15T23:59:59-05:00'),
        gradeDeadline: new Date('2027-12-10T23:59:59-05:00'),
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

    // Opening the period creates the record; the read only finds it.
    await lifecycle.open(progPeriod.id, admin);
    const detail = await tracking.findForPeriod(
      BEN_ACTIVE_ID,
      progPeriod.id,
      operator,
    );
    expect(detail.record.versionId).toBe(published.version.id);

    const [cut1, cut2] = published.version.components;
    await tracking.upsertCutoffGrade(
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
      tracking.upsertCutoffGrade(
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
    ).rejects.toThrow();

    const second = await tracking.upsertCutoffGrade(
      detail.record.id,
      {
        componentId: cut2.id,
        cumulativeGrade: 3.6,
        progressPct: 100,
        gradedOn: '2027-11-10',
        notGraded: false,
        submit: true,
      },
      operator,
    );
    expect(second.detail.record.estimatedGrade).toBe(3.6);
  });
});
