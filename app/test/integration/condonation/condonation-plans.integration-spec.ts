import { ClosureDao } from '../../../src/modules/condonation-plans/dao/closure.dao.js';
import { ClosureService } from '../../../src/modules/condonation-plans/services/closure.service.js';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { INestApplicationContext } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthorizationModule } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import {
  GenericContainer,
  type StartedTestContainer,
  Wait,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  BeneficiaryStatus,
  CondonationPlanStatus as Status,
  DurationUnit,
  EvidenceFileFormat,
  PlanReviewDecision,
  Role,
} from '../../../src/common/enums/index.js';
import type { AuthUser } from '../../../src/common/decorators/index.js';
import { AccessPolicy } from '../../../src/common/guards/access.policy.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { PrismaModule } from '../../../src/database/prisma.module.js';
import { PrismaService } from '../../../src/database/prisma.service.js';
import { TenantPrismaService } from '../../../src/database/tenant-prisma.service.js';
import { ScopeService } from '../../../src/modules/auth/index.js';
import { PrismaBeneficiaryDao } from '../../../src/modules/beneficiaries/dao/prisma-beneficiary.dao.js';
import type { NewEvidence } from '../../../src/modules/evidences/dao/evidence.dao.js';
import { PrismaEvidenceDao } from '../../../src/modules/evidences/dao/prisma-evidence.dao.js';
import { ActivityCatalogDao } from '../../../src/modules/condonation-plans/dao/activity-catalog.dao.js';
import { ActivityExecutionDao } from '../../../src/modules/condonation-plans/dao/activity-execution.dao.js';
import { CondonationPlanDao } from '../../../src/modules/condonation-plans/dao/condonation-plan.dao.js';
import { PlanVersionDao } from '../../../src/modules/condonation-plans/dao/plan-version.dao.js';
import { PrismaActivityCatalogDao } from '../../../src/modules/condonation-plans/dao/prisma-activity-catalog.dao.js';
import { PrismaActivityExecutionDao } from '../../../src/modules/condonation-plans/dao/prisma-activity-execution.dao.js';
import { PrismaCondonationPlanDao } from '../../../src/modules/condonation-plans/dao/prisma-condonation-plan.dao.js';
import { PrismaPlanVersionDao } from '../../../src/modules/condonation-plans/dao/prisma-plan-version.dao.js';
import type { CreatePlanDto } from '../../../src/modules/condonation-plans/dto/create-plan.dto.js';
import { PeriodDirectory } from '../../../src/modules/condonation-plans/period-directory.js';
import { ActivityCatalogService } from '../../../src/modules/condonation-plans/services/activity-catalog.service.js';
import { CondonationPlansService } from '../../../src/modules/condonation-plans/services/condonation-plans.service.js';
import { PlanAccessService } from '../../../src/modules/condonation-plans/services/plan-access.service.js';
import { PlanExecutionsService } from '../../../src/modules/condonation-plans/services/plan-executions.service.js';
import { PlanWorkflowService } from '../../../src/modules/condonation-plans/services/plan-workflow.service.js';
import { FakePeriodDirectory } from '../../fakes/condonation-plan-fakes.js';
import { adminUser, operatorOf, studentOf } from '../../helpers/users.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const PRISMA_CLI = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);
const IES = 'ies-plans-a';
const SCHEMA = 'ies_test_plans_a';
const PROGRAM = 'program-plans-a';
const PERIOD = 'period-plans-2026-2';

/** Real users: created_by_id and the audit log point to public."user". */
const operator: AuthUser = { ...operatorOf(IES), id: 'plans-operator' };
const admin: AuthUser = { ...adminUser, id: 'plans-admin' };

let container: StartedTestContainer;
let databaseUrl: string;
let db: pg.Pool;
let app: INestApplicationContext;
let beneficiaryId: string;
let plans: CondonationPlansService;
let workflow: PlanWorkflowService;
let executions: PlanExecutionsService;
let catalog: ActivityCatalogService;
let periods: FakePeriodDirectory;

function run(args: string[]): void {
  execFileSync(process.execPath, args, {
    cwd: ROOT,
    stdio: 'pipe',
    env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
  });
}

const planDto = (overrides: Partial<CreatePlanDto> = {}): CreatePlanDto => ({
  beneficiaryId,
  periodId: PERIOD,
  modality: 'Social service',
  year: 2026,
  durationValue: 12,
  durationUnit: DurationUnit.WEEKS,
  startDate: '2026-08-01',
  endDate: '2026-11-30',
  activities: [
    { catalogItemId: 'activity-volunteering', committedHours: 30.25 },
    {
      catalogItemId: 'activity-other',
      description: 'Community radio',
      committedHours: 10,
    },
  ],
  ...overrides,
});

describe('Condonation plans on Postgres (integration)', () => {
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
      `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at)
       VALUES ($1, 'Plans A', '920000001-1', $2, now())`,
      [IES, SCHEMA],
    );
    await db.query(
      `INSERT INTO public."user"
         (id, name, email, "emailVerified", role, "iesId", status, "createdAt", "updatedAt")
       VALUES ($1, 'Operator', 'plans-operator@example.com', true, $3, $5, 'ACTIVE', now(), now()),
              ($2, 'Admin', 'plans-admin@example.com', true, $4, NULL, 'ACTIVE', now(), now())`,
      [operator.id, admin.id, Role.IES_OPERATOR, Role.ADMIN, IES],
    );
    await db.query(
      `INSERT INTO public.programs
         (id, ies_id, name, duration_semesters, schedule, updated_at)
       VALUES ($1, $2, 'Program A', 10, 'DAY', now())`,
      [PROGRAM, IES],
    );
    await db.query(
      `INSERT INTO public.academic_periods
         (id, code, start_date, end_date, grade_deadline, updated_at)
       VALUES ($1, 'PLANS-2026-2', '2026-07-15T05:00Z', '2026-12-01T04:59Z',
               '2026-12-16T04:59Z', now())`,
      [PERIOD],
    );
    await db.query(
      `INSERT INTO public.activity_catalog (id, name, is_other) VALUES
         ('activity-volunteering', 'Voluntariado', false),
         ('activity-other', 'Otra', true)
       ON CONFLICT DO NOTHING`,
    );
    run(['scripts/migrate-tenants.ts']);

    periods = new FakePeriodDirectory();
    periods.periodIds.add(PERIOD);
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [() => ({ DATABASE_URL: databaseUrl })],
        }),
        AuthorizationModule.forRoot(),
        PrismaModule,
      ],
      providers: [
        AccessPolicy,
        ScopeService,
        ActivityCatalogService,
        ClosureDao,
        ClosureService,
        CondonationPlansService,
        PlanAccessService,
        PlanWorkflowService,
        PlanExecutionsService,
        { provide: CondonationPlanDao, useClass: PrismaCondonationPlanDao },
        { provide: PlanVersionDao, useClass: PrismaPlanVersionDao },
        { provide: ActivityExecutionDao, useClass: PrismaActivityExecutionDao },
        { provide: ActivityCatalogDao, useClass: PrismaActivityCatalogDao },
        { provide: PeriodDirectory, useValue: periods },
      ],
    }).compile();
    app = await moduleRef.init();
    plans = app.get(CondonationPlansService);
    workflow = app.get(PlanWorkflowService);
    executions = app.get(PlanExecutionsService);
    catalog = app.get(ActivityCatalogService);

    const beneficiaries = new PrismaBeneficiaryDao(
      app.get(PrismaService),
      app.get(TenantPrismaService),
    );
    beneficiaryId = (
      await beneficiaries.create({
        iesId: IES,
        fullName: 'Plan Beneficiary',
        documentNumber: '5200000001',
        email: 'plan-beneficiary@example.com',
        phone: '3000000000',
        originSchool: 'Test School',
        programId: PROGRAM,
        currentSemester: 1,
        admissionDate: '2026-02-01',
        cohortYear: 2026,
        status: BeneficiaryStatus.ACTIVE,
        statusCause: null,
        changedById: operator.id,
      })
    ).id;
    // Sanity check: the services resolve the tenant runner of PrismaModule.
    expect(app.get(TenantTransactionRunner)).toBeDefined();
    expect(app.get(AuditLogger)).toBeDefined();
  }, 300_000);

  afterAll(async () => {
    await app?.close();
    await db?.end();
    await container?.stop();
  });

  it('lists the catalog with "Other" last', async () => {
    const page = await catalog.findActive({ page: 1, limit: 20 });
    const ids = page.data.map((item) => item.id);
    // The migration loads the program's activities; the fixture adds one.
    expect(ids).toContain('activity-workshops');
    expect(ids).toContain('activity-volunteering');
    expect(ids.at(-1)).toBe('activity-other');
  });

  it('runs the F9 flow on the IES schema and keeps the database rules', async () => {
    const plan = await plans.create(planDto(), operator);
    expect(plan).toMatchObject({
      status: Status.DRAFT,
      iesId: IES,
      intensityHours: 40.25,
      startDate: '2026-08-01',
      endDate: '2026-11-30',
      evidenceCounts: { PENDING: 0, ACCEPTED: 0, REJECTED: 0 },
    });

    // The list reads the consolidated view of every IES.
    const listed = await plans.findAll({ page: 1, limit: 20 }, admin);
    expect(listed.data).toMatchObject([
      { id: plan.id, iesId: IES, intensityHours: 40.25, trafficLight: null },
    ]);

    const evidenceDao = new PrismaEvidenceDao(app.get(TenantPrismaService));
    const tenantTx = app.get(TenantTransactionRunner);
    const planEvidence = (id: string, periodId = PERIOD): NewEvidence => ({
      id,
      beneficiaryId,
      iesId: IES,
      planId: plan.id,
      previousEvidenceId: null,
      periodId,
      evidenceType: 'REPORT',
      description: null,
      filePath: `x/${id}.pdf`,
      fileFormat: EvidenceFileFormat.PDF,
      sizeBytes: 10,
      fileHash: '0'.repeat(64),
      uploadedById: operator.id,
      reviewComment: null,
      reviewedAt: null,
      reviewedById: null,
    });
    const uploadToPlan = (evidence: NewEvidence) =>
      tenantTx.run(IES, (tx) => evidenceDao.create(evidence, tx));

    await workflow.submit(plan.id, operator);
    // A plan in review does not take evidences (F10).
    await expect(
      uploadToPlan(planEvidence('ev-in-review')),
    ).rejects.toMatchObject({ status: 409 });
    await workflow.review(
      plan.id,
      { decision: PlanReviewDecision.REJECT, observations: 'Fix the dates.' },
      admin,
    );
    await plans.update(plan.id, { endDate: '2026-12-15' }, operator);
    // The student still sees what was sent, not the correction (HU-15).
    const student: AuthUser = {
      ...studentOf(IES),
      scope: { type: 'STUDENT', studentId: beneficiaryId, iesId: IES },
    };
    const asSent = {
      status: Status.IN_REVIEW,
      endDate: '2026-11-30',
      version: 1,
      rejectionCount: 0,
      reviewNotes: null,
    };
    expect(await plans.findOne(plan.id, student)).toMatchObject(asSent);
    expect(
      (await plans.findAll({ page: 1, limit: 20 }, student)).data,
    ).toMatchObject([asSent]);
    await workflow.submit(plan.id, operator);
    // The last of its two versions.
    expect(await plans.findOne(plan.id, student)).toMatchObject({
      ...asSent,
      endDate: '2026-12-15',
    });
    const approved = await workflow.review(
      plan.id,
      { decision: PlanReviewDecision.APPROVE },
      admin,
    );
    expect(approved).toMatchObject({ status: Status.APPROVED, version: 2 });

    const versions = await plans.findVersions(
      plan.id,
      { page: 1, limit: 20 },
      operator,
    );
    expect(versions.data).toMatchObject([
      {
        version: 2,
        status: Status.APPROVED,
        content: { endDate: '2026-12-15' },
      },
      { version: 1, status: Status.REJECTED, comment: 'Fix the dates.' },
    ]);

    const activityId = approved.activities[0]?.id ?? '';
    const record = await executions.record(
      plan.id,
      {
        planActivityId: activityId,
        executedOn: '2026-09-10',
        hours: 20.5,
        description: 'Reading club',
      },
      operator,
    );
    expect(record.execution.executedOn).toBe('2026-09-10');
    expect(record.progress).toEqual({
      completedHours: 20.5,
      totalIntensityHours: 40.25,
      completionPercentage: 50.93,
    });

    await db.query(
      `INSERT INTO ${SCHEMA}.evidences (id, beneficiary_id, period_id, plan_id,
         evidence_type, file_path, file_format, size_bytes, file_hash,
         status, review_comment, uploaded_by_id)
       VALUES ('ev-1', $1, $2, $3, 'REPORT', 'x/1.pdf', 'PDF', 10, $5, 'PENDING', NULL, $4),
              ('ev-2', $1, $2, $3, 'REPORT', 'x/2.pdf', 'PDF', 10, $5, 'REJECTED', 'Blurry', $4)`,
      [beneficiaryId, PERIOD, plan.id, operator.id, '0'.repeat(64)],
    );
    expect((await plans.findOne(plan.id, admin)).evidenceCounts).toEqual({
      PENDING: 1,
      ACCEPTED: 0,
      REJECTED: 1,
    });

    await executions.record(
      plan.id,
      {
        planActivityId: activityId,
        executedOn: '2026-09-11',
        hours: 19.75,
        description: 'Closing session',
      },
      operator,
    );
    await expect(uploadToPlan(planEvidence('ev-run'))).resolves.toMatchObject({
      planId: plan.id,
    });
    await expect(
      uploadToPlan(planEvidence('ev-other-period', 'period-elsewhere')),
    ).rejects.toMatchObject({ status: 404 });
    // A new version keeps the previous row; only the latest is replaced.
    await expect(
      uploadToPlan({
        ...planEvidence('ev-run-2'),
        previousEvidenceId: 'ev-run',
      }),
    ).resolves.toMatchObject({ version: 2, previousEvidenceId: 'ev-run' });
    await expect(
      uploadToPlan({
        ...planEvidence('ev-run-3'),
        previousEvidenceId: 'ev-run',
      }),
    ).rejects.toMatchObject({ status: 409 });
    const { rows: storedVersions } = await db.query<{
      id: string;
      version: number;
    }>(
      `SELECT id, version FROM ${SCHEMA}.evidences WHERE id LIKE 'ev-run%' ORDER BY version`,
    );
    expect(storedVersions).toEqual([
      { id: 'ev-run', version: 1 },
      { id: 'ev-run-2', version: 2 },
    ]);
    await db.query(
      `DELETE FROM ${SCHEMA}.evidences WHERE id IN ('ev-run-2', 'ev-run')`,
    );

    await workflow.submitReport(plan.id, operator);
    // The submitted report locks the plan for new evidences (F10).
    await expect(uploadToPlan(planEvidence('ev-late'))).rejects.toMatchObject({
      status: 409,
    });
    const evaluated = await workflow.evaluate(
      plan.id,
      { result: Status.COMPLETED },
      admin,
    );
    expect(evaluated).toMatchObject({
      status: Status.COMPLETED,
      trafficLight: 'GREEN',
    });
    await expect(
      uploadToPlan(planEvidence('ev-evaluated')),
    ).rejects.toMatchObject({ status: 409 });

    const { rows } = await db.query<{ action: string }>(
      `SELECT action FROM public.audit_logs WHERE entity_id = $1 ORDER BY created_at, id`,
      [plan.id],
    );
    expect(rows.length).toBeGreaterThanOrEqual(9);
    const closure = app.get(ClosureService);
    const dto = {
      reason: 'Verified completion',
      requirementsVerified: true,
    } as const;
    await expect(closure.close(plan.id, dto, operator)).rejects.toMatchObject({
      status: 403,
    });
    await expect(closure.close(plan.id, dto, admin)).rejects.toMatchObject({
      status: 409,
    });
    await db.query(
      `UPDATE ${SCHEMA}.evidences SET status='ACCEPTED', reviewed_at=now(), reviewed_by_id=$1 WHERE id='ev-1'`,
      [admin.id],
    );
    await expect(closure.close(plan.id, dto, admin)).rejects.toMatchObject({
      status: 409,
    });
    await db.query(
      `UPDATE ${SCHEMA}.beneficiaries SET status='GRADUATED', status_cause='GRADUATION' WHERE id=$1`,
      [beneficiaryId],
    );
    const issued = await closure.close(plan.id, dto, admin);
    expect(issued).toMatchObject({ status: 'GRADUATED', cause: 'CONDONATION' });
    const { rows: condoned } = await db.query(
      `SELECT status, status_cause FROM ${SCHEMA}.beneficiaries WHERE id=$1`,
      [beneficiaryId],
    );
    expect(condoned).toEqual([
      { status: 'GRADUATED', status_cause: 'CONDONATION' },
    ]);
    expect(await closure.read(plan.id, admin)).toEqual(issued);
    await expect(closure.close(plan.id, dto, admin)).rejects.toMatchObject({
      status: 409,
    });
    await expect(
      plans.create(
        planDto({ startDate: '2031-01-01', endDate: '2031-06-30' }),
        operator,
      ),
    ).rejects.toMatchObject({ status: 409 });

    // Reopening: reason, role and the open record are required.
    const supervisor = { ...admin, role: Role.SUPERVISOR };
    await expect(
      closure.reopen(plan.id, { reason: 'Mistake' }, operator),
    ).rejects.toMatchObject({ status: 403 });
    const reopened = await closure.reopen(
      plan.id,
      { reason: 'Closed by mistake' },
      supervisor,
    );
    expect(reopened).toMatchObject({
      status: 'GRADUATED',
      cause: 'GRADUATION',
    });
    const { rows: reopenedRows } = await db.query(
      `SELECT status, status_cause FROM ${SCHEMA}.beneficiaries WHERE id=$1`,
      [beneficiaryId],
    );
    expect(reopenedRows).toEqual([
      { status: 'GRADUATED', status_cause: 'GRADUATION' },
    ]);
    await expect(closure.read(plan.id, admin)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      closure.reopen(plan.id, { reason: 'Again' }, admin),
    ).rejects.toMatchObject({ status: 409 });
    const { rows: audited } = await db.query(
      `SELECT reason FROM public.audit_logs WHERE entity_id = $1 AND reason = 'Closed by mistake'`,
      [beneficiaryId],
    );
    expect(audited).toHaveLength(1);

    // An annulled plan stops blocking the closure.
    const stray = await plans.create(
      planDto({ startDate: '2032-01-01', endDate: '2032-06-30' }),
      operator,
    );
    await expect(closure.close(plan.id, dto, admin)).rejects.toMatchObject({
      status: 409,
    });
    await expect(
      workflow.annul(stray.id, { reason: 'Moved' }, operator),
    ).rejects.toMatchObject({ status: 403 });
    expect(
      await workflow.annul(stray.id, { reason: 'Duplicated plan' }, admin),
    ).toMatchObject({ status: Status.ANNULLED, trafficLight: null });
    await expect(
      workflow.annul(stray.id, { reason: 'Again' }, admin),
    ).rejects.toMatchObject({ status: 409 });

    // Two concurrent closings or reopenings: exactly one wins.
    const closings = await Promise.allSettled([
      closure.close(plan.id, dto, admin),
      closure.close(plan.id, dto, admin),
    ]);
    expect(closings.map((attempt) => attempt.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    const reopenings = await Promise.allSettled([
      closure.reopen(plan.id, { reason: 'Race' }, admin),
      closure.reopen(plan.id, { reason: 'Race' }, admin),
    ]);
    expect(reopenings.map((attempt) => attempt.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    await db.query(
      `UPDATE ${SCHEMA}.beneficiaries SET status='ACTIVE', status_cause=NULL WHERE id=$1`,
      [beneficiaryId],
    );
  });

  it('refuses an overlap with an active plan inside the advisory lock', async () => {
    const first = await plans.create(
      planDto({ startDate: '2027-01-01', endDate: '2027-06-30' }),
      operator,
    );
    await workflow.submit(first.id, operator);

    const attempts = await Promise.allSettled([
      plans.create(
        planDto({ startDate: '2027-06-01', endDate: '2027-08-31' }),
        operator,
      ),
      plans.create(
        planDto({ startDate: '2027-09-01', endDate: '2027-10-31' }),
        operator,
      ),
    ]);
    expect(attempts.map((attempt) => attempt.status)).toEqual([
      'rejected',
      'fulfilled',
    ]);
  });

  it('enforces the semaphore of the result in the database', async () => {
    await expect(
      db.query(
        `UPDATE ${SCHEMA}.condonation_plans SET traffic_light = 'RED' WHERE status = 'DRAFT'`,
      ),
    ).rejects.toThrow(/condonation_plans_traffic_light_check/);
  });

  describe('concurrent changes of one plan', () => {
    let year = 2040;
    const activity = (planActivityId: string, hours: number) => ({
      planActivityId,
      executedOn: '2026-09-10',
      hours,
      description: 'Reading club',
    });

    /** A DRAFT whose dates never overlap the plans of the other tests. */
    const draft = () => {
      year += 1;
      return plans.create(
        planDto({ startDate: `${year}-01-01`, endDate: `${year}-06-30` }),
        operator,
      );
    };
    const approved = async () => {
      const { id } = await draft();
      await workflow.submit(id, operator);
      return workflow.review(
        id,
        { decision: PlanReviewDecision.APPROVE },
        admin,
      );
    };

    /** Stops the next call of `method` until `release`, inside its transaction. */
    function pauseNext<T extends object>(target: T, method: keyof T & string) {
      const original = (
        target[method] as (...args: unknown[]) => Promise<unknown>
      ).bind(target);
      let release = () => undefined as void;
      const released = new Promise<void>((done) => (release = done));
      const reached = new Promise<void>((arrived) => {
        const spy = vi.spyOn(target as Record<string, never>, method as never);
        (spy as ReturnType<typeof vi.fn>).mockImplementationOnce(
          async (...args: unknown[]) => {
            arrived();
            await released;
            return original(...args);
          },
        );
      });
      return { reached, release };
    }

    /** Whether `work` ends by itself while the other transaction is open. */
    const endsMeanwhile = (work: Promise<unknown>) =>
      Promise.race([
        work.then(() => true),
        new Promise<boolean>((done) => setTimeout(() => done(false), 1000)),
      ]);

    it('sends to review the content of an edit that was being saved', async () => {
      const { id } = await draft();
      const pause = pauseNext(periods, 'assertExists');
      const editing = plans.update(id, { modality: 'Edited' }, operator);
      await pause.reached;
      const sending = workflow.submit(id, operator);
      const overtook = await endsMeanwhile(sending);
      pause.release();
      await Promise.all([editing, sending]);

      expect(overtook).toBe(false);
      const [version] = (
        await plans.findVersions(id, { page: 1, limit: 1 }, operator)
      ).data;
      expect(version?.content?.modality).toBe('Edited');
    });

    it('freezes the content stored when it gets its turn, not an older one', async () => {
      const { id } = await draft();
      const other = await db.connect();
      try {
        await other.query('BEGIN');
        await other.query(
          'SELECT pg_advisory_xact_lock(15::int, hashtext($1))',
          [beneficiaryId],
        );
        const sending = workflow.submit(id, operator);
        expect(await endsMeanwhile(sending)).toBe(false);
        await other.query(
          `UPDATE ${SCHEMA}.condonation_plans SET modality = 'Edited' WHERE id = $1`,
          [id],
        );
        await other.query('COMMIT');
        await sending;
      } finally {
        other.release();
      }

      const [version] = (
        await plans.findVersions(id, { page: 1, limit: 1 }, operator)
      ).data;
      expect(version?.content?.modality).toBe('Edited');
    });

    it('keeps both edits when two people correct different fields', async () => {
      const { id } = await draft();
      const pause = pauseNext(periods, 'assertExists');
      const first = plans.update(id, { modality: 'Edited' }, operator);
      await pause.reached;
      const second = plans.update(id, { durationValue: 20 }, operator);
      await endsMeanwhile(second);
      pause.release();
      await Promise.all([first, second]);

      expect(await plans.findOne(id, operator)).toMatchObject({
        modality: 'Edited',
        durationValue: 20,
      });
    });

    it('counts in the report the activity that was being recorded', async () => {
      const plan = await approved();
      const planActivityId = plan.activities[0]?.id ?? '';
      await executions.record(plan.id, activity(planActivityId, 1), operator);

      const pause = pauseNext(app.get(ActivityExecutionDao), 'create');
      const recording = executions.record(
        plan.id,
        activity(planActivityId, 2),
        operator,
      );
      await pause.reached;
      const reporting = workflow.submitReport(plan.id, operator);
      await endsMeanwhile(reporting);
      pause.release();
      await recording;

      expect(await reporting).toMatchObject({
        status: Status.REPORT_SUBMITTED,
        completedHours: 3,
      });
    });

    it('records two first activities at once and starts the plan only once', async () => {
      const plan = await approved();
      const planActivityId = plan.activities[0]?.id ?? '';
      const pause = pauseNext(app.get(AuditLogger), 'record');
      const first = executions.record(
        plan.id,
        activity(planActivityId, 1),
        operator,
      );
      await pause.reached;
      const second = executions.record(
        plan.id,
        activity(planActivityId, 2),
        operator,
      );
      await endsMeanwhile(second.catch(() => undefined));
      pause.release();

      const results = await Promise.allSettled([first, second]);
      expect(results.map(({ status }) => status)).toEqual([
        'fulfilled',
        'fulfilled',
      ]);
      expect(await plans.findOne(plan.id, operator)).toMatchObject({
        status: Status.IN_PROGRESS,
        completedHours: 3,
      });
    });

    it('applies only one of two opposite decisions on the same plan', async () => {
      const { id } = await draft();
      await workflow.submit(id, operator);
      const results = await Promise.allSettled([
        workflow.review(id, { decision: PlanReviewDecision.APPROVE }, admin),
        workflow.review(
          id,
          { decision: PlanReviewDecision.REJECT, observations: 'No.' },
          admin,
        ),
      ]);
      expect(results.map(({ status }) => status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      expect(results.find(({ status }) => status === 'rejected')).toMatchObject(
        { reason: { status: 409 } },
      );
    });

    it('makes a status change wait for the evidence being uploaded', async () => {
      const { id } = await draft();
      const student: AuthUser = {
        ...operator,
        id: 'plans-student',
        role: Role.STUDENT,
        scope: { type: 'STUDENT', studentId: beneficiaryId, iesId: IES },
      };
      await workflow.submit(id, operator);
      await workflow.review(
        id,
        { decision: PlanReviewDecision.REJECT, observations: 'Bad file.' },
        admin,
      );
      await workflow.returnToStudent(
        id,
        { observations: 'Upload it.' },
        operator,
      );

      const evidenceDao = new PrismaEvidenceDao(app.get(TenantPrismaService));
      const upload = (evidenceId: string, held?: Promise<void>) =>
        app.get(TenantTransactionRunner).run(IES, async (tx) => {
          await evidenceDao.create(
            {
              id: evidenceId,
              beneficiaryId,
              iesId: IES,
              planId: id,
              previousEvidenceId: null,
              periodId: PERIOD,
              evidenceType: 'REPORT',
              description: null,
              filePath: `x/${evidenceId}.pdf`,
              fileFormat: EvidenceFileFormat.PDF,
              sizeBytes: 10,
              fileHash: '0'.repeat(64),
              uploadedById: operator.id,
              reviewComment: null,
              reviewedAt: null,
              reviewedById: null,
            },
            tx,
            true,
          );
          stored();
          await held;
        });
      let stored = () => undefined as void;
      let finish = () => undefined as void;
      const inserted = new Promise<void>((done) => (stored = done));
      const held = new Promise<void>((done) => (finish = done));

      const uploading = upload('ev-race-1', held);
      await inserted;
      const answering = workflow.submitCorrection(
        id,
        { observations: 'Uploaded.' },
        student,
      );
      expect(await endsMeanwhile(answering)).toBe(false);
      finish();
      await uploading;
      expect(await answering).toMatchObject({
        status: Status.CORRECTED,
        evidenceCounts: { PENDING: 1 },
      });
      // The operator holds the plan now: the student cannot add files.
      await expect(upload('ev-race-2')).rejects.toMatchObject({ status: 409 });
    });
  });
});
