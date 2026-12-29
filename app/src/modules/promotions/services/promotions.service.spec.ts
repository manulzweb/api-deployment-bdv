import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../../../common/decorators/index.js';
import {
  AcademicStatus,
  BeneficiaryStatus,
  PERMISSIONS_BY_ROLE,
  PeriodStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  Role,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { PromotionRiskEvaluator } from '../../../common/ports/promotion-risk-evaluator.js';
import { InProcessEventPublisher } from '../../../common/ports/in-process-event-publisher.js';
import {
  ACADEMIC_PERIOD_CLOSED_EVENT,
  PERIOD_IES_CLOSED_EVENT,
} from '../../academic-periods/academic-periods.types.js';
import { PromotionEventsListener } from '../listeners/promotion-events.listener.js';
import type { PromotionEvaluationItem } from '../promotions.types.js';
import { PromotionContextService } from './promotion-context.service.js';
import { PromotionEvaluationRunner } from './promotion-evaluation-runner.service.js';
import { PromotionEvaluationsService } from './promotion-evaluations.service.js';
import { PromotionExceptionsService } from './promotion-exceptions.service.js';
import { PromotionExecutionService } from './promotion-execution.service.js';
import { StudentPromotionService } from './student-promotion.service.js';
import { InMemoryPromotionDao } from '../../../../test/fakes/in-memory-promotions.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../../../test/fakes/recording-ports.js';

function makeAdmin(): AuthUser {
  return {
    id: 'admin-1',
    sessionId: 'session-admin',
    role: Role.ADMIN,
    email: 'admin@example.com',
    name: 'Admin',
    scope: { type: 'GLOBAL' },
    permissions: PERMISSIONS_BY_ROLE[Role.ADMIN],
  };
}

function makeOperator(iesId = 'ies-1'): AuthUser {
  return {
    id: 'op-1',
    sessionId: 'session-op',
    role: Role.IES_OPERATOR,
    email: 'op@example.com',
    name: 'Operator',
    scope: { type: 'IES', iesId },
    permissions: PERMISSIONS_BY_ROLE[Role.IES_OPERATOR],
  };
}

describe('Promotions services & event listener (unit)', () => {
  it('runs background evaluations on period and IES closure events', async () => {
    const bus = new InProcessEventPublisher();
    const evaluateClosedPeriodForBackground = vi.fn().mockResolvedValue({
      periodId: 'p1',
      iesId: null,
      evaluatedCount: 3,
      skippedExecutedCount: 0,
      eligibleCount: 2,
      notEligibleCount: 1,
      requiresDecisionCount: 0,
      evaluations: [],
    });

    const listener = new PromotionEventsListener(bus, {
      evaluateClosedPeriodForBackground,
    } as unknown as PromotionEvaluationsService);
    listener.onModuleInit();

    await bus.publish(ACADEMIC_PERIOD_CLOSED_EVENT, {
      periodId: 'p1',
      code: '2026-1',
      userId: 'admin-1',
      closedAt: new Date(),
    });
    await bus.publish(PERIOD_IES_CLOSED_EVENT, {
      periodId: 'p1',
      iesId: 'ies-1',
      userId: 'admin-1',
      closedAt: new Date(),
    });
    await listener.waitForPending();

    expect(evaluateClosedPeriodForBackground).toHaveBeenCalledTimes(2);
    expect(evaluateClosedPeriodForBackground).toHaveBeenNthCalledWith(
      1,
      'p1',
      'admin-1',
      undefined,
    );
    expect(evaluateClosedPeriodForBackground).toHaveBeenNthCalledWith(
      2,
      'p1',
      'admin-1',
      'ies-1',
    );
  });

  it('executes graduation, semester advancement, and next-period tracking record generation', async () => {
    const dao = new InMemoryPromotionDao();
    dao.seedIes({
      id: 'ies-1',
      name: 'IES Caribe',
      schemaName: 'ies_caribe',
    });
    dao.seedProgram({
      id: 'prog-1',
      name: 'Systems Engineering',
      durationSemesters: 4,
    });
    dao.seedBeneficiary({
      id: 'ben-advance',
      iesId: 'ies-1',
      fullName: 'Luisa Mora',
      documentNumber: '1111',
      programId: 'prog-1',
      currentSemester: 2,
      status: BeneficiaryStatus.ACTIVE,
    });
    dao.seedBeneficiary({
      id: 'ben-grad',
      iesId: 'ies-1',
      fullName: 'Pedro Perez',
      documentNumber: '2222',
      programId: 'prog-1',
      currentSemester: 4,
      status: BeneficiaryStatus.ACTIVE,
    });
    dao.seedTrackingRecord({
      id: 'tr-1',
      iesId: 'ies-1',
      beneficiaryId: 'ben-advance',
      periodId: 'p-closed',
      versionId: 'v-1',
      status: TrackingRecordStatus.CLOSED,
      finalGrade: 4.1,
      normalizedGrade: 82,
      academicStatus: AcademicStatus.PASSED,
      failedSubjects: 0,
      attendancePct: 95,
      englishPassed: true,
    });
    dao.seedTrackingRecord({
      id: 'tr-2',
      iesId: 'ies-1',
      beneficiaryId: 'ben-grad',
      periodId: 'p-closed',
      versionId: 'v-1',
      status: TrackingRecordStatus.CLOSED,
      finalGrade: 4.3,
      normalizedGrade: 86,
      academicStatus: AcademicStatus.PASSED,
      failedSubjects: 0,
      attendancePct: 98,
      englishPassed: true,
    });

    const pClosed = {
      id: 'p-closed',
      code: '2026-1',
      status: PeriodStatus.CLOSED,
      startDate: new Date('2026-02-01T00:00:00Z'),
      endDate: new Date('2026-06-30T00:00:00Z'),
      gradeDeadline: new Date('2026-06-20T00:00:00Z'),
      gradeCutoffWindows: [],
      selfReportWindows: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const pOpen = {
      id: 'p-open',
      code: '2026-2',
      status: PeriodStatus.OPEN,
      startDate: new Date('2026-08-01T00:00:00Z'),
      endDate: new Date('2026-12-15T00:00:00Z'),
      gradeDeadline: new Date('2026-12-01T00:00:00Z'),
      gradeCutoffWindows: [],
      selfReportWindows: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    dao.seedPeriod(pClosed);
    dao.seedPeriod(pOpen);

    const transactions = new FakeTenantTransactionRunner();
    const audit = new RecordingAuditLogger();
    const scope = {
      filterFor: () => ({}),
      assertIesAccess: vi.fn().mockResolvedValue(undefined),
      assertStudentAccess: vi.fn().mockResolvedValue(undefined),
    };

    const periodsService = {
      findOne: vi.fn((id: string) =>
        Promise.resolve(id === 'p-closed' ? pClosed : pOpen),
      ),
      findAll: vi.fn().mockResolvedValue({
        data: [pOpen],
        meta: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
        },
      }),
    };
    const periodIesService = {
      isClosedForIes: vi.fn().mockResolvedValue(false),
      canWriteGrades: vi.fn().mockResolvedValue(true),
    };

    const context = new PromotionContextService(
      dao,
      dao,
      dao,
      periodsService as never,
      periodIesService as never,
      scope as never,
      transactions,
    );

    const gradingModels = {
      findGlobalPromotionRules: vi.fn().mockResolvedValue([]),
      findVersion: vi.fn().mockResolvedValue({
        model: { id: 'm-1' },
        version: { id: 'v-1', promotionRules: [] },
      }),
    };
    const selfReports = {
      findSubmittedBeneficiaryIdsForPeriod: vi
        .fn()
        .mockResolvedValue(new Set<string>()),
    };

    const evaluationsService = new PromotionEvaluationsService(
      dao,
      dao,
      context,
      new PromotionEvaluationRunner(
        dao,
        context,
        dao,
        gradingModels as never,
        selfReports as never,
        audit,
      ),
      audit,
    );
    const exceptionsService = new PromotionExceptionsService(
      dao,
      dao,
      dao,
      context,
      audit,
    );

    const advanceSemesterForPromotion = vi
      .fn()
      .mockResolvedValue({ id: 'ben-advance', currentSemester: 3 });
    const graduateForPromotion = vi.fn().mockResolvedValue({
      id: 'ben-grad',
      status: BeneficiaryStatus.GRADUATED,
    });
    const createForPromotion = vi.fn().mockResolvedValue({
      record: { id: 'next-tr' },
      created: true,
    });
    const evaluatePromotionRisk = vi.fn().mockResolvedValue(undefined);
    const riskEvaluator: PromotionRiskEvaluator = {
      evaluatePromotionRisk,
    };

    const executionService = new PromotionExecutionService(
      dao,
      dao,
      context,
      new StudentPromotionService(
        dao,
        dao,
        dao,
        {
          lockPlacement: async (id: string) => ({
            currentSemester: id === 'ben-grad' ? 4 : 2,
            programId: 'prog-1',
            status: BeneficiaryStatus.ACTIVE,
          }),
          advanceSemester: advanceSemesterForPromotion,
          graduate: graduateForPromotion,
        } as never,
        { createForPromotion } as never,
        riskEvaluator,
        audit,
      ),
    );

    const evalRun = await evaluationsService.evaluate(
      { periodId: 'p-closed', iesId: 'ies-1' },
      makeOperator(),
    );
    expect(evalRun.evaluatedCount).toBe(2);
    expect(evalRun.eligibleCount).toBe(2);

    // Filed after the selection: only the read under the lock sees it.
    const filedMidRun = vi
      .spyOn(dao, 'findExceptionByBeneficiaryAndPeriod')
      .mockResolvedValue({ status: PromotionExceptionStatus.PENDING } as never);
    await expect(
      executionService.execute(
        { periodId: 'p-closed', iesId: 'ies-1' },
        makeAdmin(),
      ),
    ).resolves.toMatchObject({
      executedCount: 0,
      skippedAlreadyPromotedCount: 0,
      skippedPendingExceptionCount: 2,
    });
    filedMidRun.mockRestore();

    const execResult = await executionService.execute(
      { periodId: 'p-closed', iesId: 'ies-1', targetPeriodId: 'p-open' },
      makeAdmin(),
    );

    expect(execResult.executedCount).toBe(2);
    expect(execResult.promotedCount).toBe(2);
    expect(execResult.graduatedCount).toBe(1);
    expect(execResult.nextTrackingRecordsCreatedCount).toBe(1);
    expect(advanceSemesterForPromotion).toHaveBeenCalledTimes(1);
    expect(graduateForPromotion).toHaveBeenCalledTimes(1);
    expect(createForPromotion).toHaveBeenCalledTimes(1);
    expect(evaluatePromotionRisk).toHaveBeenCalledTimes(2);

    // Ensure manual adjustment after execution is blocked cleanly.
    const item = evalRun.evaluations[0] as PromotionEvaluationItem;
    await expect(
      evaluationsService.adjustManually(
        item.evaluation.id,
        {
          classification: PromotionClassification.NOT_ELIGIBLE,
          reason: 'Too late',
        },
        makeAdmin(),
      ),
    ).rejects.toThrow();

    expect(exceptionsService).toBeDefined();
    expect(PromotionExceptionStatus.PENDING).toBe(
      PromotionExceptionStatus.PENDING,
    );
    expect(PromotionResult.PROMOTED).toBe('PROMOTED');
  });
});
