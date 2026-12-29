import { describe, expect, it } from 'vitest';
import {
  AcademicStatus,
  BeneficiaryStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import { PromotionMapper } from './promotion.mapper.js';

describe('PromotionMapper', () => {
  const now = new Date('2026-06-20T15:00:00.000Z');

  it('maps consolidated evaluation items with nested exception and promotion summaries', () => {
    const dto = PromotionMapper.toEvaluationResponse({
      evaluation: {
        id: 'eval-1',
        iesId: 'ies-1',
        beneficiaryId: 'ben-1',
        periodId: 'per-1',
        trackingRecordId: 'track-1',
        currentSemester: 8,
        programDurationSemesters: 8,
        computedClassification: PromotionClassification.NOT_ELIGIBLE,
        effectiveClassification: PromotionClassification.ELIGIBLE,
        evaluatedRules: [
          {
            ruleId: 'r-1',
            indicator: 'finalGrade',
            operator: '>=',
            expectedValue: 3,
            actualValue: 3.4,
            blocking: true,
            passed: true,
            source: 'MODEL',
          },
        ],
        manualAdjustmentReason: 'Verified extra transcript.',
        adjustedById: 'admin-1',
        adjustedAt: now,
        evaluatedAt: now,
        updatedAt: now,
      },
      iesName: 'IES Norte',
      beneficiaryName: 'Ana Gomez',
      documentNumber: '100200300',
      beneficiaryStatus: BeneficiaryStatus.ACTIVE,
      programId: 'prog-1',
      programName: 'Sistemas',
      periodCode: '2026-1',
      trackingStatus: TrackingRecordStatus.CLOSED,
      finalGrade: 3.4,
      normalizedGrade: 68,
      academicStatus: AcademicStatus.PASSED,
      failedSubjects: 0,
      attendancePct: 92,
      englishPassed: true,
      selfReportSubmitted: true,
      willGraduateIfPromoted: true,
      adjustedByName: 'Admin One',
      exceptionRequest: {
        id: 'exc-1',
        status: PromotionExceptionStatus.APPROVED,
        reason: 'Medical note',
        requestedById: 'op-1',
        requestedAt: now,
        reviewedById: 'admin-1',
        reviewedAt: now,
        reviewComment: 'Approved',
      },
      promotion: {
        id: 'prom-1',
        result: PromotionResult.PROMOTED,
        previousSemester: 8,
        newSemester: 8,
        notes: 'Graduated',
        registeredById: 'admin-1',
        approvedById: null,
        createdAt: now,
      },
    });

    expect(dto.willGraduateIfPromoted).toBe(true);
    expect(dto.adjustedAt).toBe(now.toISOString());
    expect(dto.exceptionRequest?.status).toBe(
      PromotionExceptionStatus.APPROVED,
    );
    expect(dto.promotion?.result).toBe(PromotionResult.PROMOTED);
  });

  it('maps promotion execution summaries cleanly', () => {
    const response = PromotionMapper.toExecutionResponse({
      periodId: 'per-1',
      iesId: 'ies-1',
      targetPeriodId: 'per-2',
      executedCount: 1,
      promotedCount: 1,
      notPromotedCount: 0,
      exceptionApprovedCount: 0,
      graduatedCount: 0,
      nextTrackingRecordsCreatedCount: 1,
      skippedAlreadyPromotedCount: 0,
      skippedPendingTrackingCount: 0,
      skippedPendingExceptionCount: 0,
      promotions: [
        {
          promotion: {
            id: 'prom-1',
            iesId: 'ies-1',
            beneficiaryId: 'ben-1',
            periodId: 'per-1',
            trackingRecordId: 'track-1',
            previousSemester: 1,
            newSemester: 2,
            result: PromotionResult.PROMOTED,
            evaluatedRules: [],
            notes: null,
            registeredById: 'op-1',
            approvedById: null,
            createdAt: now,
          },
          iesName: 'IES Norte',
          beneficiaryName: 'Carlos Ruiz',
          documentNumber: '123456',
          beneficiaryStatus: BeneficiaryStatus.ACTIVE,
          programId: 'prog-1',
          programName: 'Derecho',
          periodCode: '2026-1',
          registeredByName: 'Operador IES',
          approvedByName: null,
          graduated: false,
        },
      ],
    });

    expect(response.nextTrackingRecordsCreatedCount).toBe(1);
    expect(response.promotions[0]?.createdAt).toBe(now.toISOString());
  });
});
