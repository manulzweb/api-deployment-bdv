import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AcademicStatus,
  BeneficiaryStatus,
  CutoffGradeStatus,
  Role,
  TrackingRecordStatus,
} from '../../../src/common/enums/index.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { RiskDao } from '../../../src/modules/risk/dao/risk.dao.js';
import { PolicyDao } from '../../../src/modules/risk/dao/policy.dao.js';
import { initialPolicy } from '../../../src/modules/risk/rules/risk-defaults.js';
import { InMemoryRiskDao } from '../../fakes/in-memory-risk.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { AcademicTrackingModule } from '../../../src/modules/academic-tracking/academic-tracking.module.js';
import { EffectiveGradingModelDao } from '../../../src/modules/academic-tracking/dao/effective-grading-model.dao.js';
import { CutoffGradeDao } from '../../../src/modules/academic-tracking/dao/cutoff-grade.dao.js';
import { TrackingConsolidatedDao } from '../../../src/modules/academic-tracking/dao/tracking-consolidated.dao.js';
import { TrackingGenerationDao } from '../../../src/modules/academic-tracking/dao/tracking-generation.dao.js';
import { TrackingRecordDao } from '../../../src/modules/academic-tracking/dao/tracking-record.dao.js';
import { ClosedPeriodDao } from '../../../src/modules/grading-models/dao/closed-period.dao.js';
import { GradingModelAssignmentDao } from '../../../src/modules/grading-models/dao/grading-model-assignment.dao.js';
import { GradingModelDao } from '../../../src/modules/grading-models/dao/grading-model.dao.js';
import { GradingModelsModule } from '../../../src/modules/grading-models/grading-models.module.js';
import { ProgramBeneficiaryDao } from '../../../src/modules/programs/dao/program-beneficiary.dao.js';
import { ProgramDao } from '../../../src/modules/programs/dao/program.dao.js';
import { ProgramsService } from '../../../src/modules/programs/programs.service.js';
import {
  InMemoryClosedPeriodDao,
  InMemoryGradingModelAssignmentDao,
  InMemoryGradingModelDao,
} from '../../fakes/in-memory-grading-models.js';
import {
  FakeProgramBeneficiaryDao,
  InMemoryProgramDao,
} from '../../fakes/in-memory-programs.js';
import {
  InMemoryEffectiveGradingModelDao,
  InMemoryTrackingRecordDao,
} from '../../fakes/in-memory-tracking.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../fakes/recording-ports.js';
import {
  BEFORE_2027_PERIODS,
  startClockAt,
  stopClock,
} from '../../helpers/program-clock.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

const transactions = new FakeTenantTransactionRunner();
const audit = new RecordingAuditLogger();
const trackingDao = new InMemoryTrackingRecordDao();
const riskDao = new InMemoryRiskDao(trackingDao);
const effectiveModels = new InMemoryEffectiveGradingModelDao();
const closedPeriods = new InMemoryClosedPeriodDao();

@Global()
@Module({
  providers: [{ provide: TenantTransactionRunner, useValue: transactions }],
  exports: [TenantTransactionRunner],
})
class InMemoryTenantTransactionModule {}

describe('Academic tracking (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let supervisor: ApiSession;
  let operatorA: ApiSession;
  let operatorB: ApiSession;
  let studentSession: ApiSession;

  let iesAId: string;
  let iesBId: string;
  let periodId: string;
  let versionId: string;
  let cut1Id: string;
  let cut2Id: string;
  let cut3Id: string;
  const studentAId = 'ben-e2e-a';
  const studentBId = 'ben-e2e-b';

  beforeAll(async () => {
    startClockAt(BEFORE_2027_PERIODS);
    api = await TestApi.start(
      [
        ConfigModule.forRoot({ isGlobal: true }),
        InMemoryTenantTransactionModule,
        GradingModelsModule,
        AcademicTrackingModule,
      ],
      (builder) =>
        builder
          .overrideProvider(PolicyDao)
          .useValue(riskDao.policies)
          .overrideProvider(RiskDao)
          .useValue(riskDao)
          .overrideProvider(AuditLogger)
          .useValue(audit)
          .overrideProvider(TrackingRecordDao)
          .useValue(trackingDao)
          .overrideProvider(TrackingGenerationDao)
          .useValue(trackingDao)
          .overrideProvider(CutoffGradeDao)
          .useValue(trackingDao)
          .overrideProvider(TrackingConsolidatedDao)
          .useValue(trackingDao)
          .overrideProvider(EffectiveGradingModelDao)
          .useValue(effectiveModels)
          .overrideProvider(GradingModelDao)
          .useClass(InMemoryGradingModelDao)
          .overrideProvider(GradingModelAssignmentDao)
          .useClass(InMemoryGradingModelAssignmentDao)
          .overrideProvider(ClosedPeriodDao)
          .useValue(closedPeriods)
          .overrideProvider(ProgramsService)
          .useValue({ findReference: async () => null })
          .overrideProvider(ProgramDao)
          .useClass(InMemoryProgramDao)
          .overrideProvider(ProgramBeneficiaryDao)
          .useClass(FakeProgramBeneficiaryDao),
    );

    admin = await api.signInAs(Role.ADMIN);
    supervisor = await api.signInAs(Role.SUPERVISOR);

    const firstIesResponse = await admin
      .post('/ies', { name: 'University A', taxId: '900111222-1' })
      .expect(201);
    iesAId = (firstIesResponse.body as { id: string }).id;

    const secondIesResponse = await admin
      .post('/ies', { name: 'University B', taxId: '900111222-2' })
      .expect(201);
    iesBId = (secondIesResponse.body as { id: string }).id;

    operatorA = await api.signInAs(Role.IES_OPERATOR, iesAId);
    operatorB = await api.signInAs(Role.IES_OPERATOR, iesBId);
    studentSession = await api.signInAs(Role.STUDENT, iesAId, studentAId);

    const periodRes = await admin
      .post('/academic-periods', {
        code: 'TRK-2027-1',
        startDate: '2027-01-15',
        endDate: '2027-06-30',
        gradeDeadline: '2027-07-15',
      })
      .expect(201);
    periodId = (periodRes.body as { id: string }).id;
    riskDao.periods.add(periodId);
    riskDao.policies.institutions.add(iesAId);
    riskDao.policies.institutions.add(iesBId);

    const modelRes = await admin
      .post('/grading-models', {
        code: 'TRK_M1_3',
        name: '3 Weighted Cutoffs with English',
        modelType: 'CUTOFFS',
        scaleMin: 0,
        scaleMax: 5,
        decimals: 2,
        passingGrade: 3,
        riskThreshold: 3.3,
        periodicity: 'SEMIANNUAL',
        tracksAttendance: true,
        minAttendancePct: 80,
        englishMode: 'EXTRACURRICULAR',
        englishPassingGrade: 3.5,
        tracksMerits: true,
        tracksFailedSubjects: true,
        maxFailedSubjects: 1,
        cutoffConfig: {
          gradeType: 'WEIGHTED',
          missingCutoffPolicy: 'EXCLUDE',
        },
        components: [
          { name: 'Cut 1', weightPct: 30, required: true },
          { name: 'Cut 2', weightPct: 30, required: true },
          { name: 'Cut 3', weightPct: 40, required: false },
        ],
      })
      .expect(201);
    versionId = (modelRes.body as { versions: Array<{ id: string }> })
      .versions[0].id;

    const published = await admin
      .post(`/grading-model-versions/${versionId}/publish`)
      .expect(200);
    const components = (
      published.body as { components: Array<{ id: string; position: number }> }
    ).components;
    cut1Id = components[0].id;
    cut2Id = components[1].id;
    cut3Id = components[2].id;

    await admin
      .post(`/ies/${iesAId}/grading-model-assignments`, {
        versionId,
        fromPeriodId: periodId,
        programId: null,
        reason: null,
      })
      .expect(201);

    trackingDao.seedIes({ id: iesAId, schemaName: 'ies_a' });
    trackingDao.seedIes({ id: iesBId, schemaName: 'ies_b' });
    trackingDao.seedPeriodCode(periodId, 'TRK-2027-1');
    trackingDao.seedVersionComponents(
      versionId,
      components.map((item) => ({
        id: item.id,
        position: item.position,
        name: `Cut ${item.position}`,
        weightPct: item.position === 3 ? 40 : 30,
        required: true,
      })),
    );
    trackingDao.seedBeneficiary({
      id: studentAId,
      iesId: iesAId,
      programId: 'prog-a',
      currentSemester: 2,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Ana Torres',
      documentNumber: 'DOC-A1',
      programName: 'Systems',
    });
    trackingDao.seedBeneficiary({
      id: studentBId,
      iesId: iesBId,
      programId: 'prog-b',
      currentSemester: 2,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Luis Garcia',
      documentNumber: 'DOC-B1',
      programName: 'Law',
    });

    effectiveModels.registerPeriod(periodId, new Date('2027-01-15T05:00:00Z'));
    effectiveModels.assign({
      iesId: iesAId,
      programId: null,
      versionId,
      fromPeriodId: periodId,
      toPeriodId: null,
    });
    effectiveModels.assign({
      iesId: iesBId,
      programId: null,
      versionId,
      fromPeriodId: periodId,
      toPeriodId: null,
    });

    await admin.post(`/academic-periods/${periodId}/open`).expect(200);
    await vi.waitFor(async () => {
      const res = await operatorA
        .get(`/tracking-records?periodId=${periodId}`)
        .expect(200);
      expect((res.body as { data: unknown[] }).data).toHaveLength(1);
    });
  });

  afterAll(async () => {
    stopClock();
    await api?.close();
  });

  it('requires authentication and enforces permissions and IES scope isolation', async () => {
    const failure = await api.anonymous().get('/tracking-records').expect(401);
    expect(failure.body).toMatchObject({
      statusCode: 401,
      message: expect.anything(),
    });

    const recordRes = await operatorA
      .get(`/beneficiaries/${studentAId}/tracking-records/${periodId}`)
      .expect(200);
    const recordId = (recordRes.body as { id: string }).id;

    // Operator B cannot view or edit student A's record (404, not 403).
    await operatorB.get(`/tracking-records/${recordId}`).expect(404);
    await operatorB
      .get(`/beneficiaries/${studentAId}/tracking-records/${periodId}`)
      .expect(404);

    // Student cannot mutate cutoffs or metrics (403).
    await studentSession
      .post(`/tracking-records/${recordId}/cutoff-grades`, {
        componentId: cut1Id,
        grade: 4,
      })
      .expect(403);

    // Operator cannot approve closure (403); only ADMIN has TRACKING_RECORD_REVIEW.
    await operatorA.post(`/tracking-records/${recordId}/close`).expect(403);
    await supervisor.post(`/tracking-records/${recordId}/close`).expect(403);
  });

  it('rejects calculated fields on input DTOs and executes full tracking flow', async () => {
    // Batch listener already created the tracking record for studentA on period open!
    const sheetRes = await operatorA
      .get(`/beneficiaries/${studentAId}/tracking-records/${periodId}`)
      .expect(200);
    const recordId = (sheetRes.body as { id: string }).id;
    expect(
      (sheetRes.body as { gradingModel: { code: string } }).gradingModel.code,
    ).toBe('TRK_M1_3');

    // Reject manual calculated fields with 400 (z.strictObject).
    await operatorA
      .post(`/tracking-records/${recordId}/cutoff-grades`, {
        componentId: cut1Id,
        grade: 4.5,
        estimatedGrade: 4.5,
      })
      .expect(400);

    // Submit cutoff 1 (4.5).
    const first = await operatorA
      .post(`/tracking-records/${recordId}/cutoff-grades`, {
        componentId: cut1Id,
        grade: 4.5,
        gradedOn: '2027-02-15',
        submit: true,
      })
      .expect(200);
    const firstCutoffId = (
      first.body as { cutoffGrade: { id: string; status: CutoffGradeStatus } }
    ).cutoffGrade.id;
    expect(
      (first.body as { cutoffGrade: { status: CutoffGradeStatus } }).cutoffGrade
        .status,
    ).toBe(CutoffGradeStatus.SUBMITTED);

    // Attempting to overwrite SUBMITTED cutoff via POST fails with 409.
    await operatorA
      .post(`/tracking-records/${recordId}/cutoff-grades`, {
        componentId: cut1Id,
        grade: 4.0,
        submit: true,
      })
      .expect(409);

    // Submit cutoff 2 with sharp drop (4.5 -> 1.2 -> avg 2.85 < 3.0 AT_RISK) and observations -> warning!
    const second = await operatorA
      .post(`/tracking-records/${recordId}/cutoff-grades`, {
        componentId: cut2Id,
        grade: 1.2,
        gradedOn: '2027-04-01',
        observations: 'Needs tutoring after drop',
        submit: true,
      })
      .expect(200);
    expect(
      (second.body as { warnings: Array<{ code: string }> }).warnings[0]?.code,
    ).toBe('SHARP_GRADE_DROP');
    await operatorA
      .post(`/tracking-records/${recordId}/request-closure`)
      .expect(409);
    expect(
      (
        second.body as {
          trackingRecord: {
            academicStatus: AcademicStatus;
            estimatedGrade: number;
          };
        }
      ).trackingRecord.academicStatus,
    ).toBe(AcademicStatus.AT_RISK);

    // Correct cutoff 1 via PATCH with mandatory correctionReason and verify history.
    await operatorA
      .patch(`/tracking-records/${recordId}/cutoff-grades/${firstCutoffId}`, {
        grade: 4.8,
        correctionReason: 'Grading rubric updated',
      })
      .expect(200);

    const historyRes = await operatorA
      .get(
        `/tracking-records/${recordId}/cutoff-grades/${firstCutoffId}/history`,
      )
      .expect(200);
    const historyBody = historyRes.body as {
      cutoffId: string;
      entries: Array<{
        action: string;
        reason: string | null;
        previousValue: { grade: number | null } | null;
        newValue: { grade: number | null } | null;
      }>;
    };
    expect(historyBody.cutoffId).toBe(firstCutoffId);
    expect(historyBody.entries).toHaveLength(2);
    expect(historyBody.entries[1]).toMatchObject({
      action: 'UPDATE',
      reason: 'Grading rubric updated',
      previousValue: expect.objectContaining({ grade: 4.5 }),
      newValue: expect.objectContaining({ grade: 4.8 }),
    });

    // Reject manual calculated `passed` on English input (400).
    await operatorA
      .patch(`/tracking-records/${recordId}/metrics`, {
        englishRecord: { applies: true, grade: 4.2, passed: false },
      })
      .expect(400);

    // Update metrics + extracurricular English.
    await operatorA
      .patch(`/tracking-records/${recordId}/metrics`, {
        attendancePct: 92,
        failedSubjects: 0,
        merits: 'Lab assistant',
        englishRecord: { applies: true, grade: 4.2, languageLevel: 'B1' },
      })
      .expect(200);

    // Submit cutoff 3 -> computes finalGrade and normalizedGrade.
    const third = await operatorA
      .post(`/tracking-records/${recordId}/cutoff-grades`, {
        componentId: cut3Id,
        grade: 4.0,
        gradedOn: '2027-05-20',
        submit: true,
      })
      .expect(200);
    // (4.8 * 30 + 1.2 * 30 + 4.0 * 40) / 100 = (144 + 36 + 160) / 100 = 3.4
    expect(
      (third.body as { trackingRecord: { finalGrade: number } }).trackingRecord
        .finalGrade,
    ).toBe(3.4);
    expect(
      (third.body as { trackingRecord: { normalizedGrade: number } })
        .trackingRecord.normalizedGrade,
    ).toBe(68);
    expect(riskDao.history.at(-1)).toMatchObject({
      beneficiaryId: studentAId,
      periodId,
      dimension: 'OVERALL',
      level: 'MODERATE',
    });
    expect(
      riskDao.history.some((item) => item.beneficiaryId === studentBId),
    ).toBe(false);

    // State machine: OPEN -> CLOSURE_REQUESTED -> CORRECTION_PENDING -> CLOSURE_REQUESTED -> CLOSED
    await operatorA
      .post(`/tracking-records/${recordId}/request-closure`)
      .expect(200);

    await admin
      .post(`/tracking-records/${recordId}/return-for-correction`, {
        reason: 'Please confirm second cutoff date',
      })
      .expect(200);

    await operatorA
      .post(`/tracking-records/${recordId}/request-closure`)
      .expect(200);

    const closed = await admin
      .post(`/tracking-records/${recordId}/close`)
      .expect(200);
    expect((closed.body as { status: TrackingRecordStatus }).status).toBe(
      TrackingRecordStatus.CLOSED,
    );

    // Consolidated query returns only operator's IES for operatorA, and all IES for supervisor/admin.
    const opList = await operatorA
      .get(`/tracking-records?periodId=${periodId}`)
      .expect(200);
    expect((opList.body as { data: unknown[] }).data).toHaveLength(1);

    const supList = await supervisor
      .get(`/tracking-records?periodId=${periodId}`)
      .expect(200);
    expect((supList.body as { data: unknown[] }).data).toHaveLength(2);
    expect((supList.body as { meta: { total: number } }).meta.total).toBe(2);
  });

  it('isolates risk reads and manual recalculations by beneficiary and IES', async () => {
    const history = `/beneficiaries/${studentAId}/risk-assessments`;
    const current = `${history}/${periodId}`;
    const recalculate = `${current}/recalculate`;
    const body = { reason: 'Verify corrected data' };
    await api.anonymous().get(history).expect(401);
    await operatorB.get(current).expect(404);
    await operatorB.get(history).expect(404);
    await studentSession
      .get(`/beneficiaries/${studentBId}/risk-assessments`)
      .expect(404);
    await operatorB.post(recalculate, body).expect(404);
    await supervisor.post(recalculate, body).expect(403);
    await studentSession.post(recalculate, body).expect(403);
    await admin.post(recalculate, { reason: ' ' }).expect(400);
    await admin.post(recalculate, { ...body, iesId: iesBId }).expect(400);
    await admin.post(`${history}/missing/recalculate`, body).expect(404);
    await admin.get(`${history}/missing`).expect(404);
    await admin.get(`${history}?limit=101`).expect(400);
    await admin.get(`${history}?dimension=OTHER`).expect(400);
    const first = await operatorA.post(recalculate, body).expect(200);
    const count = riskDao.history.length;
    const second = await admin.post(recalculate, body).expect(200);
    const supervised = await supervisor.get(current).expect(200);
    expect(supervised.body).toEqual(first.body);
    expect(riskDao.history).toHaveLength(count);
    expect(audit.entries.at(-1)).toMatchObject({
      entity: 'risk_assessments',
      userId: expect.any(String),
      studentId: studentAId,
      reason: body.reason,
    });
    const staff = await admin.get(current).expect(200);
    expect(staff.body).toEqual(second.body);
    expect(staff.body).toMatchObject({
      beneficiaryId: studentAId,
      periodId,
      assessments: expect.arrayContaining([
        expect.objectContaining({
          dimension: 'OVERALL',
          appliedRules: expect.any(Object),
        }),
      ]),
    });
    const own = await studentSession.get(current).expect(200);
    // Condonation would tell the student that a plan was rejected (HU-15).
    type Assessments = { assessments: { dimension: string }[] };
    const { assessments, ...head } = first.body as Assessments;
    expect(own.body).toEqual({
      ...head,
      assessments: assessments.filter((row) => row.dimension !== 'CONDONATION'),
    });
    const hidden = `${history}?dimension=CONDONATION`;
    expect((await studentSession.get(hidden).expect(200)).body).toMatchObject({
      data: [],
      meta: { total: 0 },
    });
    expect(
      ((await operatorA.get(hidden).expect(200)).body as { data: unknown[] })
        .data.length,
    ).toBeGreaterThan(0);
    const explanation = `/beneficiaries/${studentAId}/risk-explanations?periodId=${periodId}`;
    const explained = await operatorA.get(explanation).expect(200);
    expect(explained.body).toMatchObject({
      periodId,
      overall: { criticalReasons: [] },
    });
    type Explained = {
      dimensions: {
        dimension: string;
        level: string;
        indicators?: unknown[];
      }[];
    };
    const restricted = ['WELLBEING', 'LIFE_PROJECT'];
    const dimensionsOf = (body: unknown) =>
      (body as Explained).dimensions.map((row) => row);
    const admins = await admin.get(explanation).expect(200);
    for (const body of [admins.body, explained.body]) {
      const rows = dimensionsOf(body);
      expect(rows.map((row) => row.dimension)).toEqual(
        expect.arrayContaining(restricted),
      );
      expect(rows.every((row) => Array.isArray(row.indicators))).toBe(true);
    }
    const supervisedExplained = await supervisor.get(explanation).expect(200);
    const supervisedRows = dimensionsOf(supervisedExplained.body);
    expect(supervisedExplained.body).toMatchObject({
      periodId,
      overall: { level: expect.any(String) },
    });
    expect(supervisedRows.map((row) => row.dimension)).toEqual(
      expect.arrayContaining(restricted),
    );
    for (const row of supervisedRows) {
      expect(row.level).toEqual(expect.any(String));
      expect('score' in row).toBe(true);
      expect('indicators' in row).toBe(!restricted.includes(row.dimension));
    }
    const supervisedTracking = await supervisor
      .get(`/beneficiaries/${studentAId}/tracking-records/${periodId}`)
      .expect(200);
    expect(supervisedTracking.body).toMatchObject({
      observations: null,
      recommendations: null,
    });
    await operatorB.get(explanation).expect(404);
    await studentSession.get(explanation).expect(403);
    const mismatched = await api.signInAs(Role.STUDENT, iesBId, studentAId);
    await mismatched.get(current).expect(404);
    await mismatched.get(history).expect(404);
    const isolated = await mismatched
      .get(`/tracking-records?periodId=${periodId}`)
      .expect(200);
    expect(isolated.body).toMatchObject({ data: [], meta: { total: 0 } });
    const rows = (own.body as { assessments: { appliedRules: unknown }[] })
      .assessments;
    expect(rows).toHaveLength(4);
    expect(rows.every((row) => row.appliedRules === null)).toBe(true);
    const page = await studentSession
      .get(`${history}?periodId=${periodId}&dimension=OVERALL&page=1&limit=1`)
      .expect(200);
    expect(page.body).toMatchObject({
      data: [{ dimension: 'OVERALL', periodId, appliedRules: null }],
      meta: { page: 1, limit: 1 },
    });
    expect((page.body as { meta: { total: number } }).meta.total).toBe(
      riskDao.history.filter(
        (r) =>
          r.beneficiaryId === studentAId &&
          r.periodId === periodId &&
          r.dimension === 'OVERALL',
      ).length,
    );
  });

  it('validates administrator policy changes, preserves scope and records the actor', async () => {
    const local = `/risk-policies/${iesAId}`;
    const global = '/risk-policies/global';
    const policy = { ...initialPolicy, mode: 'WEIGHTED' };
    const body = { policy, reason: 'Change for this institution' };
    await api.anonymous().get(global).expect(401);
    for (const session of [studentSession, operatorA, supervisor]) {
      await session.get(local).expect(403);
      await session.patch(global, body).expect(403);
    }
    await admin.get('/risk-policies/missing').expect(404);
    await admin.patch('/risk-policies/missing', body).expect(404);
    await admin
      .patch(local, {
        ...body,
        policy: { ...policy, weights: { ...policy.weights, ACADEMIC: 0 } },
      })
      .expect(400);
    await admin.patch(local, { ...body, reason: '  ' }).expect(400);
    await admin.patch(local, { ...body, userId: 'spoofed' }).expect(400);
    await admin.patch(global, { ...body, policy: initialPolicy }).expect(200);
    const written = await admin.patch(local, body).expect(200);
    expect(written.body).toEqual({ queued: 0 });
    expect(audit.entries.at(-1)).toMatchObject({
      entity: 'risk_policies',
      iesId: iesAId,
      userId: expect.any(String),
      reason: body.reason,
      newValue: policy,
    });
    const read = await admin.get(local).expect(200);
    expect(read.body).toMatchObject({ global: initialPolicy, local: policy });
    const inherited = await admin.get(`/risk-policies/${iesBId}`).expect(200);
    expect(inherited.body).toMatchObject({
      global: initialPolicy,
      local: null,
    });
  });

  it('creates a new tracking record explicitly via POST /tracking-records with Location header', async () => {
    const newPeriodRes = await admin
      .post('/academic-periods', {
        code: 'TRK-2027-2',
        startDate: '2027-07-15',
        endDate: '2027-12-15',
        gradeDeadline: '2027-12-20',
      })
      .expect(201);
    const period2Id = (newPeriodRes.body as { id: string }).id;

    // Cannot create on SCHEDULED period (409).
    await operatorA
      .post('/tracking-records', {
        beneficiaryId: studentAId,
        periodId: period2Id,
      })
      .expect(409);

    effectiveModels.registerPeriod(period2Id, new Date('2027-07-15T05:00:00Z'));
    await admin.post(`/academic-periods/${period2Id}/open`).expect(200);

    // Already created by listener? Let's test explicit POST on a newly seeded student!
    const ben3 = 'ben-e2e-a3';
    trackingDao.seedBeneficiary({
      id: ben3,
      iesId: iesAId,
      programId: 'prog-a',
      currentSemester: 1,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Carlos Ruiz',
      documentNumber: 'DOC-A3',
      programName: 'Systems',
    });

    // Read-only GET never creates a missing record (404).
    await operatorA
      .get(`/beneficiaries/${ben3}/tracking-records/${period2Id}`)
      .expect(404);

    const created = await operatorA
      .post('/tracking-records', {
        beneficiaryId: ben3,
        periodId: period2Id,
      })
      .expect(201);
    const createdId = (created.body as { id: string }).id;
    expect(created.headers.location).toBe(
      `/api/v1/tracking-records/${createdId}`,
    );

    // Duplicate POST -> 409.
    await operatorA
      .post('/tracking-records', {
        beneficiaryId: ben3,
        periodId: period2Id,
      })
      .expect(409);
  });

  it('requires extracurricular English before closure unless marked not applicable', async () => {
    const sheetB = await operatorB
      .get(`/beneficiaries/${studentBId}/tracking-records/${periodId}`)
      .expect(200);
    const recordBId = (sheetB.body as { id: string }).id;

    for (const [componentId, grade, gradedOn] of [
      [cut1Id, 4.0, '2027-02-15'],
      [cut2Id, 4.0, '2027-04-10'],
      [cut3Id, 4.0, '2027-05-20'],
    ] as const) {
      await operatorB
        .post(`/tracking-records/${recordBId}/cutoff-grades`, {
          componentId,
          grade,
          gradedOn,
          submit: true,
        })
        .expect(200);
    }

    await operatorB
      .post(`/tracking-records/${recordBId}/request-closure`)
      .expect(409);

    await operatorB
      .patch(`/tracking-records/${recordBId}/metrics`, {
        englishRecord: { applies: false },
      })
      .expect(200);

    await operatorB
      .post(`/tracking-records/${recordBId}/request-closure`)
      .expect(200);
  });
});
