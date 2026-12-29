import type { Page } from '../../../common/dto/page.js';
import type {
  PromotionBatchExecutionResult,
  PromotionEvaluationItem,
  PromotionEvaluationRunResult,
  PromotionExceptionItem,
  PromotionItem,
} from '../promotions.types.js';
import type {
  PromotionEvaluationItemResponseDto,
  PromotionEvaluationListResponseDto,
  PromotionEvaluationRunResponseDto,
  PromotionExceptionItemResponseDto,
  PromotionExceptionListResponseDto,
  PromotionExecutionResponseDto,
  PromotionItemResponseDto,
  PromotionListResponseDto,
} from '../dto/promotion-response.dto.js';

function toEvaluationItemResponse(
  item: PromotionEvaluationItem,
): PromotionEvaluationItemResponseDto {
  const { evaluation } = item;
  return {
    id: evaluation.id,
    iesId: evaluation.iesId,
    iesName: item.iesName,
    beneficiaryId: evaluation.beneficiaryId,
    beneficiaryName: item.beneficiaryName,
    documentNumber: item.documentNumber,
    beneficiaryStatus: item.beneficiaryStatus,
    programId: item.programId,
    programName: item.programName,
    periodId: evaluation.periodId,
    periodCode: item.periodCode,
    trackingRecordId: evaluation.trackingRecordId,
    trackingStatus: item.trackingStatus,
    currentSemester: evaluation.currentSemester,
    programDurationSemesters: evaluation.programDurationSemesters,
    willGraduateIfPromoted: item.willGraduateIfPromoted,
    finalGrade: item.finalGrade,
    normalizedGrade: item.normalizedGrade,
    academicStatus: item.academicStatus,
    failedSubjects: item.failedSubjects,
    attendancePct: item.attendancePct,
    englishPassed: item.englishPassed,
    selfReportSubmitted: item.selfReportSubmitted,
    computedClassification: evaluation.computedClassification,
    effectiveClassification: evaluation.effectiveClassification,
    evaluatedRules: evaluation.evaluatedRules,
    manualAdjustmentReason: evaluation.manualAdjustmentReason,
    adjustedById: evaluation.adjustedById,
    adjustedByName: item.adjustedByName,
    adjustedAt: evaluation.adjustedAt?.toISOString() ?? null,
    evaluatedAt: evaluation.evaluatedAt.toISOString(),
    updatedAt: evaluation.updatedAt.toISOString(),
    exceptionRequest: item.exceptionRequest
      ? {
          id: item.exceptionRequest.id,
          status: item.exceptionRequest.status,
          reason: item.exceptionRequest.reason,
          requestedById: item.exceptionRequest.requestedById,
          requestedAt: item.exceptionRequest.requestedAt.toISOString(),
          reviewedById: item.exceptionRequest.reviewedById,
          reviewedAt: item.exceptionRequest.reviewedAt?.toISOString() ?? null,
          reviewComment: item.exceptionRequest.reviewComment,
        }
      : null,
    promotion: item.promotion
      ? {
          id: item.promotion.id,
          result: item.promotion.result,
          previousSemester: item.promotion.previousSemester,
          newSemester: item.promotion.newSemester,
          notes: item.promotion.notes,
          registeredById: item.promotion.registeredById,
          approvedById: item.promotion.approvedById,
          createdAt: item.promotion.createdAt.toISOString(),
        }
      : null,
  };
}

function toExceptionItemResponse(
  item: PromotionExceptionItem,
): PromotionExceptionItemResponseDto {
  const { exception } = item;
  return {
    id: exception.id,
    iesId: exception.iesId,
    iesName: item.iesName,
    evaluationId: exception.evaluationId,
    beneficiaryId: exception.beneficiaryId,
    beneficiaryName: item.beneficiaryName,
    documentNumber: item.documentNumber,
    programId: item.programId,
    programName: item.programName,
    periodId: exception.periodId,
    periodCode: item.periodCode,
    currentSemester: item.currentSemester,
    programDurationSemesters: item.programDurationSemesters,
    computedClassification: item.computedClassification,
    effectiveClassification: item.effectiveClassification,
    reason: exception.reason,
    status: exception.status,
    requestedById: exception.requestedById,
    requestedByName: item.requestedByName,
    requestedAt: exception.requestedAt.toISOString(),
    reviewedById: exception.reviewedById,
    reviewedByName: item.reviewedByName,
    reviewedAt: exception.reviewedAt?.toISOString() ?? null,
    reviewComment: exception.reviewComment,
    createdAt: exception.createdAt.toISOString(),
    updatedAt: exception.updatedAt.toISOString(),
  };
}

function toPromotionItemResponse(
  item: PromotionItem,
): PromotionItemResponseDto {
  const { promotion } = item;
  return {
    id: promotion.id,
    iesId: promotion.iesId,
    iesName: item.iesName,
    beneficiaryId: promotion.beneficiaryId,
    beneficiaryName: item.beneficiaryName,
    documentNumber: item.documentNumber,
    beneficiaryStatus: item.beneficiaryStatus,
    programId: item.programId,
    programName: item.programName,
    periodId: promotion.periodId,
    periodCode: item.periodCode,
    trackingRecordId: promotion.trackingRecordId,
    previousSemester: promotion.previousSemester,
    newSemester: promotion.newSemester,
    result: promotion.result,
    graduated: item.graduated,
    evaluatedRules: promotion.evaluatedRules,
    notes: promotion.notes,
    registeredById: promotion.registeredById,
    registeredByName: item.registeredByName,
    approvedById: promotion.approvedById,
    approvedByName: item.approvedByName,
    createdAt: promotion.createdAt.toISOString(),
  };
}

/** Pure mappers from promotion domain aggregates to API response DTOs. */
export const PromotionMapper = {
  toEvaluationResponse: toEvaluationItemResponse,

  toEvaluationPageResponse(
    page: Page<PromotionEvaluationItem>,
  ): PromotionEvaluationListResponseDto {
    return {
      data: page.data.map(toEvaluationItemResponse),
      meta: page.meta,
    };
  },

  toEvaluationRunResponse(
    run: PromotionEvaluationRunResult,
  ): PromotionEvaluationRunResponseDto {
    return {
      periodId: run.periodId,
      iesId: run.iesId,
      evaluatedCount: run.evaluatedCount,
      skippedExecutedCount: run.skippedExecutedCount,
      eligibleCount: run.eligibleCount,
      notEligibleCount: run.notEligibleCount,
      requiresDecisionCount: run.requiresDecisionCount,
      evaluations: run.evaluations.map(toEvaluationItemResponse),
    };
  },

  toExceptionResponse: toExceptionItemResponse,

  toExceptionPageResponse(
    page: Page<PromotionExceptionItem>,
  ): PromotionExceptionListResponseDto {
    return {
      data: page.data.map(toExceptionItemResponse),
      meta: page.meta,
    };
  },

  toPromotionResponse: toPromotionItemResponse,

  toPromotionPageResponse(page: Page<PromotionItem>): PromotionListResponseDto {
    return {
      data: page.data.map(toPromotionItemResponse),
      meta: page.meta,
    };
  },

  toExecutionResponse(
    execution: PromotionBatchExecutionResult,
  ): PromotionExecutionResponseDto {
    return {
      periodId: execution.periodId,
      iesId: execution.iesId,
      targetPeriodId: execution.targetPeriodId,
      executedCount: execution.executedCount,
      promotedCount: execution.promotedCount,
      notPromotedCount: execution.notPromotedCount,
      exceptionApprovedCount: execution.exceptionApprovedCount,
      graduatedCount: execution.graduatedCount,
      nextTrackingRecordsCreatedCount:
        execution.nextTrackingRecordsCreatedCount,
      skippedAlreadyPromotedCount: execution.skippedAlreadyPromotedCount,
      skippedPendingTrackingCount: execution.skippedPendingTrackingCount,
      skippedPendingExceptionCount: execution.skippedPendingExceptionCount,
      promotions: execution.promotions.map(toPromotionItemResponse),
    };
  },
};
