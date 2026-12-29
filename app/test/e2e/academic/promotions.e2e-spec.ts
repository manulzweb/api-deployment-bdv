import { RiskDao } from '../../../src/modules/risk/dao/risk.dao.js';
import { PolicyDao } from '../../../src/modules/risk/dao/policy.dao.js';
import { InMemoryRiskDao } from '../../fakes/in-memory-risk.js';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BeneficiaryStatus,
  PeriodStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  Role,
} from '../../../src/common/enums/index.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { AcademicTrackingModule } from '../../../src/modules/academic-tracking/academic-tracking.module.js';
import { EffectiveGradingModelDao } from '../../../src/modules/academic-tracking/dao/effective-grading-model.dao.js';
import { CutoffGradeDao } from '../../../src/modules/academic-tracking/dao/cutoff-grade.dao.js';
import { TrackingConsolidatedDao } from '../../../src/modules/academic-tracking/dao/tracking-consolidated.dao.js';
import { TrackingGenerationDao } from '../../../src/modules/academic-tracking/dao/tracking-generation.dao.js';
import { TrackingRecordDao } from '../../../src/modules/academic-tracking/dao/tracking-record.dao.js';
import { BeneficiariesModule } from '../../../src/modules/beneficiaries/beneficiaries.module.js';
import { ImportOperationDao } from '../../../src/modules/beneficiaries/dao/import-operation.dao.js';
import { InMemoryImportOperationDao } from '../../fakes/in-memory-import-operations.js';
import { BeneficiaryDao } from '../../../src/modules/beneficiaries/dao/beneficiary.dao.js';
import { StudentAccountDao } from '../../../src/modules/beneficiaries/dao/student-account.dao.js';
import { IesDirectory } from '../../../src/modules/beneficiaries/ies-directory.js';
import { ProgramDirectory } from '../../../src/modules/beneficiaries/program-directory.js';
import { ClosedPeriodDao } from '../../../src/modules/grading-models/dao/closed-period.dao.js';
import { GradingModelAssignmentDao } from '../../../src/modules/grading-models/dao/grading-model-assignment.dao.js';
import { GradingModelDao } from '../../../src/modules/grading-models/dao/grading-model.dao.js';
import { GradingModelsModule } from '../../../src/modules/grading-models/grading-models.module.js';
import { ProgramBeneficiaryDao } from '../../../src/modules/programs/dao/program-beneficiary.dao.js';
import { ProgramDao } from '../../../src/modules/programs/dao/program.dao.js';
import { ProgramsService } from '../../../src/modules/programs/programs.service.js';
import { PromotionEvaluationDao } from '../../../src/modules/promotions/dao/promotion-evaluation.dao.js';
import { PromotionExceptionDao } from '../../../src/modules/promotions/dao/promotion-exception.dao.js';
import { PromotionDao } from '../../../src/modules/promotions/dao/promotion.dao.js';
import { PromotionsModule } from '../../../src/modules/promotions/promotions.module.js';
import {
  promotionEvaluationItemResponseSchema,
  promotionEvaluationListResponseSchema,
  promotionEvaluationRunResponseSchema,
  promotionExceptionItemResponseSchema,
  promotionExceptionListResponseSchema,
  promotionExecutionResponseSchema,
  promotionItemResponseSchema,
  promotionListResponseSchema,
} from '../../../src/modules/promotions/schemas/promotion-response.schema.js';
import { SelfReportBeneficiaryLookup } from '../../../src/modules/self-reports/beneficiary-lookup.js';
import { SelfReportFormDao } from '../../../src/modules/self-reports/dao/self-report-form.dao.js';
import { SelfReportQuestionDao } from '../../../src/modules/self-reports/dao/self-report-question.dao.js';
import { SelfReportDao } from '../../../src/modules/self-reports/dao/self-report.dao.js';
import { SelfReportsModule } from '../../../src/modules/self-reports/self-reports.module.js';
import { AccountInvitation } from '../../../src/modules/users/account-invitation.js';
import {
  FakeProgramDirectory,
  InMemoryBeneficiaryDao,
} from '../../fakes/beneficiary-fakes.js';
import {
  InMemoryClosedPeriodDao,
  InMemoryGradingModelAssignmentDao,
  InMemoryGradingModelDao,
} from '../../fakes/in-memory-grading-models.js';
import {
  FakeProgramBeneficiaryDao,
  InMemoryProgramDao,
} from '../../fakes/in-memory-programs.js';
import { InMemoryPromotionDao } from '../../fakes/in-memory-promotions.js';
import {
  InMemoryEffectiveGradingModelDao,
  InMemoryTrackingRecordDao,
} from '../../fakes/in-memory-tracking.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../fakes/recording-ports.js';
import {
  FakeSelfReportBeneficiaryLookup,
  FakeSelfReportDao,
  FakeSelfReportFormDao,
  FakeSelfReportQuestionDao,
} from '../../fakes/self-report-fakes.js';
import { InMemoryStudentAccountDao } from '../../fakes/student-account-fakes.js';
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
const programDirectory = new FakeProgramDirectory();
const beneficiaryDao = new InMemoryBeneficiaryDao(programDirectory);
const promotionDao = new InMemoryPromotionDao();

promotionDao.attachLiveStores({
  beneficiaries: beneficiaryDao,
  tracking: trackingDao,
});

@Global()
@Module({
  providers: [{ provide: TenantTransactionRunner, useValue: transactions }],
  exports: [TenantTransactionRunner],
})
class InMemoryTenantTransactionModule {}

describe('Promotions (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let supervisor: ApiSession;
  let operatorA: ApiSession;
  let operatorB: ApiSession;
  let studentA1Session: ApiSession;

  let iesAId: string;
  let iesBId: string;
  let closedPeriodId: string;
  let openNextPeriodId: string;
  let versionId: string;
  let cut1Id: string;
  let cut2Id: string;

  let benEligibleId: string;
  let benGraduatingId: string;
  let benAtRiskId: string;
  let benExceptionId: string;
  let benOtherIesId: string;

  beforeAll(async () => {
    startClockAt(BEFORE_2027_PERIODS);
    api = await TestApi.start(
      [
        ConfigModule.forRoot({ isGlobal: true }),
        InMemoryTenantTransactionModule,
        GradingModelsModule,
        AcademicTrackingModule,
        BeneficiariesModule,
        SelfReportsModule,
        PromotionsModule,
      ],
      (builder) =>
        builder
          .overrideProvider(TenantTransactionRunner)
          .useValue(transactions)
          .overrideProvider(RiskDao)
          .useValue(riskDao)
          .overrideProvider(PolicyDao)
          .useValue(riskDao.policies)
          .overrideProvider(AuditLogger)
          .useValue(audit)
          .overrideProvider(ImportOperationDao)
          .useClass(InMemoryImportOperationDao)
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
          .useClass(FakeProgramBeneficiaryDao)
          .overrideProvider(BeneficiaryDao)
          .useValue(beneficiaryDao)
          .overrideProvider(StudentAccountDao)
          .useClass(InMemoryStudentAccountDao)
          .overrideProvider(AccountInvitation)
          .useValue({ send: async () => undefined })
          .overrideProvider(IesDirectory)
          .useValue({ exists: async () => true })
          .overrideProvider(ProgramDirectory)
          .useValue(programDirectory)
          .overrideProvider(SelfReportDao)
          .useClass(FakeSelfReportDao)
          .overrideProvider(SelfReportFormDao)
          .useClass(FakeSelfReportFormDao)
          .overrideProvider(SelfReportQuestionDao)
          .useClass(FakeSelfReportQuestionDao)
          .overrideProvider(SelfReportBeneficiaryLookup)
          .useClass(FakeSelfReportBeneficiaryLookup)
          .overrideProvider(PromotionEvaluationDao)
          .useValue(promotionDao)
          .overrideProvider(PromotionExceptionDao)
          .useValue(promotionDao)
          .overrideProvider(PromotionDao)
          .useValue(promotionDao),
    );

    admin = await api.signInAs(Role.ADMIN);
    supervisor = await api.signInAs(Role.SUPERVISOR);

    const iesARes = await admin
      .post('/ies', { name: 'IES Atlantico', taxId: '900800100-1' })
      .expect(201);
    iesAId = (iesARes.body as { id: string }).id;

    const secondIesRes = await admin
      .post('/ies', { name: 'IES Pacifico', taxId: '900800200-2' })
      .expect(201);
    iesBId = (secondIesRes.body as { id: string }).id;

    promotionDao.seedIes({
      id: iesAId,
      name: 'IES Atlantico',
      schemaName: 'ies_atlantico',
    });
    promotionDao.seedIes({
      id: iesBId,
      name: 'IES Pacifico',
      schemaName: 'ies_pacifico',
    });

    operatorA = await api.signInAs(Role.IES_OPERATOR, iesAId);
    operatorB = await api.signInAs(Role.IES_OPERATOR, iesBId);

    const closedRes = await admin
      .post('/academic-periods', {
        code: 'PRM-2027-1',
        startDate: '2027-01-15',
        endDate: '2027-06-30',
        gradeDeadline: '2027-07-15',
      })
      .expect(201);
    closedPeriodId = (closedRes.body as { id: string }).id;

    const nextRes = await admin
      .post('/academic-periods', {
        code: 'PRM-2027-2',
        startDate: '2027-08-01',
        endDate: '2027-12-15',
        gradeDeadline: '2027-12-20',
      })
      .expect(201);
    openNextPeriodId = (nextRes.body as { id: string }).id;

    promotionDao.seedPeriod({
      id: closedPeriodId,
      code: 'PRM-2027-1',
      status: (closedRes.body as { status: never }).status,
      startDate: new Date('2027-01-15'),
      endDate: new Date('2027-06-30'),
      gradeDeadline: new Date('2027-07-15'),
      gradeCutoffWindows: [],
      selfReportWindows: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    promotionDao.seedPeriod({
      id: openNextPeriodId,
      code: 'PRM-2027-2',
      status: (nextRes.body as { status: never }).status,
      startDate: new Date('2027-08-01'),
      endDate: new Date('2027-12-15'),
      gradeDeadline: new Date('2027-12-20'),
      gradeCutoffWindows: [],
      selfReportWindows: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const modelRes = await admin
      .post('/grading-models', {
        code: 'PRM_M1_2',
        name: '2 Weighted Cutoffs with Promotion Rules',
        modelType: 'CUTOFFS',
        scaleMin: 0,
        scaleMax: 5,
        decimals: 2,
        passingGrade: 3,
        riskThreshold: 3.3,
        periodicity: 'SEMIANNUAL',
        tracksAttendance: true,
        minAttendancePct: 75,
        englishMode: 'NOT_APPLICABLE',
        tracksMerits: false,
        tracksFailedSubjects: true,
        maxFailedSubjects: 2,
        cutoffConfig: {
          gradeType: 'WEIGHTED',
          missingCutoffPolicy: 'EXCLUDE',
        },
        components: [
          { name: 'Cut 1', weightPct: 50, required: true },
          { name: 'Cut 2', weightPct: 50, required: true },
        ],
        promotionRules: [
          {
            indicator: 'finalGrade',
            operator: '>=',
            value: 3,
            blocking: true,
          },
          {
            indicator: 'attendancePct',
            operator: '>=',
            value: 80,
            blocking: false,
          },
        ],
      })
      .expect(201);
    versionId = (modelRes.body as { versions: Array<{ id: string }> })
      .versions[0].id;
    const pubRes = await admin
      .post(`/grading-model-versions/${versionId}/publish`)
      .expect(200);
    const components = (
      pubRes.body as { components: Array<{ id: string; position: number }> }
    ).components;
    cut1Id = components[0].id;
    cut2Id = components[1].id;
    trackingDao.seedIes({ id: iesAId, schemaName: 'ies_atlantico' });
    trackingDao.seedIes({ id: iesBId, schemaName: 'ies_pacifico' });
    trackingDao.seedPeriodCode(closedPeriodId, 'PRM-2027-1');
    trackingDao.seedPeriodCode(openNextPeriodId, 'PRM-2027-2');
    trackingDao.seedVersionComponents(
      versionId,
      components.map((item) => ({
        id: item.id,
        position: item.position,
        name: `Cut ${item.position}`,
        weightPct: 50,
        required: true,
      })),
    );

    programDirectory.programs.set('prog-a', {
      id: 'prog-a',
      iesId: iesAId,
      active: true,
      durationSemesters: 4,
    });
    programDirectory.programs.set('prog-b', {
      id: 'prog-b',
      iesId: iesBId,
      active: true,
      durationSemesters: 4,
    });
    promotionDao.seedProgram({
      id: 'prog-a',
      name: 'Industrial Engineering',
      durationSemesters: 4,
    });
    promotionDao.seedProgram({
      id: 'prog-b',
      name: 'Business Administration',
      durationSemesters: 4,
    });

    effectiveModels.registerPeriod(closedPeriodId, new Date('2027-01-15'));
    effectiveModels.registerPeriod(openNextPeriodId, new Date('2027-08-01'));
    effectiveModels.assign({
      iesId: iesAId,
      programId: null,
      versionId,
      fromPeriodId: closedPeriodId,
      toPeriodId: openNextPeriodId,
    });
    effectiveModels.assign({
      iesId: iesBId,
      programId: null,
      versionId,
      fromPeriodId: closedPeriodId,
      toPeriodId: openNextPeriodId,
    });

    const createBen = async (
      session: ApiSession,
      payload: {
        iesId: string;
        programId: string;
        fullName: string;
        documentNumber: string;
        email: string;
        currentSemester: number;
      },
    ) => {
      const res = await session
        .post('/beneficiaries', {
          ...payload,
          phone: '3001112233',
          originSchool: 'Central High School',
          admissionDate: '2024-02-01',
          cohortYear: 2024,
        })
        .expect(201);
      return (res.body as { id: string }).id;
    };

    benEligibleId = await createBen(admin, {
      iesId: iesAId,
      programId: 'prog-a',
      fullName: 'Carlos Perez',
      documentNumber: '10101010',
      email: 'carlos.promo@example.com',
      currentSemester: 2,
    });
    benGraduatingId = await createBen(admin, {
      iesId: iesAId,
      programId: 'prog-a',
      fullName: 'Sofia Vargas',
      documentNumber: '20202020',
      email: 'sofia.grad@example.com',
      currentSemester: 4,
    });
    benAtRiskId = await createBen(admin, {
      iesId: iesAId,
      programId: 'prog-a',
      fullName: 'Mateo Rojas',
      documentNumber: '30303030',
      email: 'mateo.risk@example.com',
      currentSemester: 1,
    });
    benExceptionId = await createBen(admin, {
      iesId: iesAId,
      programId: 'prog-a',
      fullName: 'Valeria Castro',
      documentNumber: '40404040',
      email: 'valeria.exc@example.com',
      currentSemester: 1,
    });
    benOtherIesId = await createBen(admin, {
      iesId: iesBId,
      programId: 'prog-b',
      fullName: 'Diego Silva',
      documentNumber: '50505050',
      email: 'diego.iesb@example.com',
      currentSemester: 1,
    });

    studentA1Session = await api.signInAs(Role.STUDENT, iesAId, benEligibleId);

    // Open closedPeriodId temporarily so IES A completes & closes tracking records.
    await admin.post(`/academic-periods/${closedPeriodId}/open`).expect(200);

    const completeAndCloseRecord = async (
      opSession: ApiSession,
      benId: string,
      iesId: string,
      programId: string,
      semester: number,
      grade1: number,
      grade2: number,
      attendancePct: number,
      observations?: string,
    ) => {
      const ben = beneficiaryDao.rows.get(benId);
      trackingDao.seedBeneficiary({
        id: benId,
        iesId,
        programId,
        currentSemester: semester,
        status: BeneficiaryStatus.ACTIVE,
        fullName: ben?.fullName ?? 'Beneficiary',
        documentNumber: ben?.documentNumber ?? '0000',
        programName: promotionDao.programs.get(programId)?.name ?? 'Program',
      });
      const created = await opSession
        .post('/tracking-records', {
          beneficiaryId: benId,
          periodId: closedPeriodId,
        })
        .expect(201);
      const recordId = (created.body as { id: string }).id;

      await opSession
        .post(`/tracking-records/${recordId}/cutoff-grades`, {
          componentId: cut1Id,
          grade: grade1,
          gradedOn: '2027-03-10',
          ...(observations && { observations }),
          submit: true,
        })
        .expect(200);
      await opSession
        .post(`/tracking-records/${recordId}/cutoff-grades`, {
          componentId: cut2Id,
          grade: grade2,
          gradedOn: '2027-06-10',
          ...(observations && { observations }),
          submit: true,
        })
        .expect(200);
      await opSession
        .patch(`/tracking-records/${recordId}/metrics`, {
          attendancePct,
          failedSubjects: grade1 < 3 ? 2 : 0,
          observations: observations ?? 'Seguimiento completo.',
        })
        .expect(200);
      await opSession
        .post(`/tracking-records/${recordId}/request-closure`)
        .expect(200);
      await admin.post(`/tracking-records/${recordId}/close`).expect(200);
    };

    await completeAndCloseRecord(
      operatorA,
      benEligibleId,
      iesAId,
      'prog-a',
      2,
      4.0,
      4.2,
      92,
    );
    await completeAndCloseRecord(
      operatorA,
      benGraduatingId,
      iesAId,
      'prog-a',
      4,
      4.5,
      4.5,
      96,
    );
    // Grade 3.5 passes >=3 blocking rule, but attendancePct 70 fails non-blocking >=80 rule -> REQUIRES_DECISION
    await completeAndCloseRecord(
      operatorA,
      benAtRiskId,
      iesAId,
      'prog-a',
      1,
      3.5,
      3.5,
      70,
      'Baja asistencia justificada.',
    );
    // Grade 2.2 fails blocking >=3 -> NOT_ELIGIBLE
    await completeAndCloseRecord(
      operatorA,
      benExceptionId,
      iesAId,
      'prog-a',
      1,
      2.2,
      2.2,
      88,
      'Enfermedad prolongada en semestre.',
    );
    await completeAndCloseRecord(
      operatorB,
      benOtherIesId,
      iesBId,
      'prog-b',
      1,
      4.0,
      4.0,
      90,
    );
  });

  afterAll(async () => {
    stopClock();
    await api.close();
  });

  it('rejects unauthenticated access and enforces closed-period + RBAC guards', async () => {
    await api.anonymous().get('/promotion-evaluations').expect(401);

    await operatorA
      .post('/promotion-evaluations', { periodId: closedPeriodId })
      .expect(409);

    await supervisor
      .post('/promotion-evaluations', { periodId: closedPeriodId })
      .expect(403);

    await studentA1Session
      .post('/promotion-evaluations', { periodId: closedPeriodId })
      .expect(403);
  });

  it('evaluates closed period, isolates IES scope with 404, supports manual adjustment and exception workflow', async () => {
    await admin.post(`/academic-periods/${closedPeriodId}/close`).expect(200);
    // The promotions fake keeps its own copy of the periods.
    const seeded = promotionDao.periods.get(closedPeriodId);
    if (seeded) seeded.status = PeriodStatus.CLOSED;
    await admin.post(`/academic-periods/${openNextPeriodId}/open`).expect(200);

    // Operator A cannot evaluate IES B -> 404.
    await operatorA
      .post('/promotion-evaluations', {
        periodId: closedPeriodId,
        iesId: iesBId,
      })
      .expect(404);

    const evalRes = await operatorA
      .post('/promotion-evaluations', { periodId: closedPeriodId })
      .expect(200);
    expect(
      promotionEvaluationRunResponseSchema.safeParse(evalRes.body).success,
    ).toBe(true);
    const runBody = evalRes.body as {
      evaluatedCount: number;
      eligibleCount: number;
      notEligibleCount: number;
      requiresDecisionCount: number;
      evaluations: Array<{
        id: string;
        beneficiaryId: string;
        effectiveClassification: PromotionClassification;
        willGraduateIfPromoted: boolean;
      }>;
    };
    expect(runBody.evaluatedCount).toBe(4);
    expect(runBody.eligibleCount).toBe(2);
    expect(runBody.requiresDecisionCount).toBe(1);
    expect(runBody.notEligibleCount).toBe(1);

    const atRiskEval = runBody.evaluations.find(
      (item) => item.beneficiaryId === benAtRiskId,
    )!;
    const failedEval = runBody.evaluations.find(
      (item) => item.beneficiaryId === benExceptionId,
    )!;
    const gradEval = runBody.evaluations.find(
      (item) => item.beneficiaryId === benGraduatingId,
    )!;
    expect(gradEval.willGraduateIfPromoted).toBe(true);

    // Cross-tenant isolation: operatorB cannot view or adjust IES A evaluations.
    await operatorB.get(`/promotion-evaluations/${atRiskEval.id}`).expect(404);
    await operatorB
      .patch(`/promotion-evaluations/${atRiskEval.id}/adjustment`, {
        classification: PromotionClassification.ELIGIBLE,
        reason: 'Cross-tenant attempt',
      })
      .expect(404);

    // List evaluations with Zod contract verification.
    const listEvalRes = await operatorA
      .get(`/promotion-evaluations?periodId=${closedPeriodId}`)
      .expect(200);
    expect(
      promotionEvaluationListResponseSchema.safeParse(listEvalRes.body).success,
    ).toBe(true);

    await operatorA
      .patch(`/promotion-evaluations/${failedEval.id}/adjustment`, {
        classification: PromotionClassification.ELIGIBLE,
        reason: 'Manual change without approval',
      })
      .expect(409);
    // Manual adjustment requires reason and overrides effectiveClassification.
    await operatorA
      .patch(`/promotion-evaluations/${atRiskEval.id}/adjustment`, {
        classification: PromotionClassification.ELIGIBLE,
      })
      .expect(400);

    const adjustedRes = await operatorA
      .patch(`/promotion-evaluations/${atRiskEval.id}/adjustment`, {
        classification: PromotionClassification.ELIGIBLE,
        reason: 'Incapacity justified by university medical board.',
      })
      .expect(200);
    expect(
      promotionEvaluationItemResponseSchema.safeParse(adjustedRes.body).success,
    ).toBe(true);
    expect(
      (adjustedRes.body as { effectiveClassification: string })
        .effectiveClassification,
    ).toBe(PromotionClassification.ELIGIBLE);

    // Exception request for failedEval.
    const excRes = await operatorA
      .post('/promotion-exceptions', {
        evaluationId: failedEval.id,
        reason: 'Medical hospitalization justified recovery plan.',
      })
      .expect(201);
    expect(
      promotionExceptionItemResponseSchema.safeParse(excRes.body).success,
    ).toBe(true);
    const exceptionId = (excRes.body as { id: string }).id;

    // Duplicate exception is rejected with 409.
    await operatorA
      .post('/promotion-exceptions', {
        evaluationId: failedEval.id,
        reason: 'Duplicate attempt',
      })
      .expect(409);

    // IES_OPERATOR cannot approve or reject exceptions (ADMIN only -> 403).
    await operatorA
      .post(`/promotion-exceptions/${exceptionId}/approve`, {})
      .expect(403);
    await operatorA
      .post(`/promotion-exceptions/${exceptionId}/reject`, {
        reason: 'Operator cannot reject',
      })
      .expect(403);

    // Admin rejection requires mandatory reason -> verify 400 when missing, then approve in workflow.
    await admin
      .post(`/promotion-exceptions/${exceptionId}/reject`, {})
      .expect(400);

    const approvedExcRes = await admin
      .post(`/promotion-exceptions/${exceptionId}/approve`, {
        comment: 'Approved with academic recovery plan.',
      })
      .expect(200);
    expect(
      (approvedExcRes.body as { status: PromotionExceptionStatus }).status,
    ).toBe(PromotionExceptionStatus.APPROVED);

    const excListRes = await admin
      .get(`/promotion-exceptions?periodId=${closedPeriodId}`)
      .expect(200);
    expect(
      promotionExceptionListResponseSchema.safeParse(excListRes.body).success,
    ).toBe(true);
  });

  it('executes bulk promotion, graduates final-semester student, creates next tracking records, and audits history', async () => {
    effectiveModels.assign({
      iesId: iesAId,
      programId: null,
      versionId,
      fromPeriodId: openNextPeriodId,
      toPeriodId: null,
    });
    const execRes = await admin
      .post('/promotions/execute', {
        periodId: closedPeriodId,
        iesId: iesAId,
        targetPeriodId: openNextPeriodId,
        notes: 'Cierre de promocion 2026-1.',
      })
      .expect(200);

    expect(
      promotionExecutionResponseSchema.safeParse(execRes.body).success,
    ).toBe(true);

    const execBody = execRes.body as {
      executedCount: number;
      promotedCount: number;
      exceptionApprovedCount: number;
      graduatedCount: number;
      nextTrackingRecordsCreatedCount: number;
      promotions: Array<{
        id: string;
        beneficiaryId: string;
        previousSemester: number;
        newSemester: number;
        result: PromotionResult;
        graduated: boolean;
      }>;
    };

    expect(execBody.executedCount).toBe(4);
    expect(execBody.promotedCount).toBe(3); // Eligible + Graduating + manually adjusted AtRisk
    expect(execBody.exceptionApprovedCount).toBe(1);
    expect(execBody.graduatedCount).toBe(1);
    // 3 ACTIVE promoted students get next-period tracking records; 1 GRADUATED does NOT!
    expect(execBody.nextTrackingRecordsCreatedCount).toBe(3);

    const eligiblePromo = execBody.promotions.find(
      (item) => item.beneficiaryId === benEligibleId,
    )!;
    expect(eligiblePromo.previousSemester).toBe(2);
    expect(eligiblePromo.newSemester).toBe(3);
    expect(eligiblePromo.graduated).toBe(false);

    const gradPromo = execBody.promotions.find(
      (item) => item.beneficiaryId === benGraduatingId,
    )!;
    expect(gradPromo.previousSemester).toBe(4);
    expect(gradPromo.newSemester).toBe(4);
    expect(gradPromo.graduated).toBe(true);

    const excPromo = execBody.promotions.find(
      (item) => item.beneficiaryId === benExceptionId,
    )!;
    expect(excPromo.result).toBe(PromotionResult.EXCEPTION_APPROVED);
    expect(excPromo.newSemester).toBe(2);

    // Beneficiary state reflects updates in store.
    expect(beneficiaryDao.rows.get(benEligibleId)?.currentSemester).toBe(3);
    expect(beneficiaryDao.rows.get(benEligibleId)?.status).toBe(
      BeneficiaryStatus.ACTIVE,
    );
    expect(beneficiaryDao.rows.get(benGraduatingId)?.status).toBe(
      BeneficiaryStatus.GRADUATED,
    );

    // Next-period tracking record created ONLY for non-graduated beneficiaries.
    const nextForEligible = await trackingDao.findByBeneficiaryAndPeriod(
      iesAId,
      benEligibleId,
      openNextPeriodId,
    );
    expect(nextForEligible?.record.semester).toBe(3);

    const nextForGraduated = await trackingDao.findByBeneficiaryAndPeriod(
      iesAId,
      benGraduatingId,
      openNextPeriodId,
    );
    expect(nextForGraduated).toBeNull();

    // Duplicate single execution fails with 409 Conflict.
    await operatorA
      .post('/promotions/execute', {
        periodId: closedPeriodId,
        beneficiaryIds: [benEligibleId],
      })
      .expect(409);

    // Student can read only their own promotions via GET /promotions.
    const studentList = await studentA1Session.get('/promotions').expect(200);
    expect(
      promotionListResponseSchema.safeParse(studentList.body).success,
    ).toBe(true);
    const items = (
      studentList.body as { data: Array<{ beneficiaryId: string }> }
    ).data;
    expect(items).toHaveLength(1);
    expect(items[0]?.beneficiaryId).toBe(benEligibleId);

    const foreign = await api.signInAs(Role.STUDENT, iesBId, benEligibleId);
    const isolated = await foreign.get('/promotions').expect(200);
    expect(isolated.body).toMatchObject({ data: [] });
    const detailRes = await studentA1Session
      .get(`/promotions/${eligiblePromo.id}`)
      .expect(200);
    expect(promotionItemResponseSchema.safeParse(detailRes.body).success).toBe(
      true,
    );
  });
});
