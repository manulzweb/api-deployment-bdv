import {
  PromotionClassification,
  PromotionResult,
} from '../../../common/enums/index.js';
import type {
  PromotionBatchExecutionResult,
  PromotionEvaluationItem,
  PromotionEvaluationRunResult,
} from '../promotions.types.js';

/** What the promotion of one student left behind. */
export interface AppliedPromotion {
  promotionId: string;
  result: PromotionResult;
  graduated: boolean;
  nextRecordCreated: boolean;
}

/** The counters of an execution, from the promotions it applied. */
export function tallyPromotions(
  applied: readonly AppliedPromotion[],
): Pick<
  PromotionBatchExecutionResult,
  | 'executedCount'
  | 'promotedCount'
  | 'notPromotedCount'
  | 'exceptionApprovedCount'
  | 'graduatedCount'
  | 'nextTrackingRecordsCreatedCount'
> {
  const withResult = (result: PromotionResult) =>
    applied.filter((item) => item.result === result).length;
  return {
    executedCount: applied.length,
    promotedCount: withResult(PromotionResult.PROMOTED),
    notPromotedCount: withResult(PromotionResult.NOT_PROMOTED),
    exceptionApprovedCount: withResult(PromotionResult.EXCEPTION_APPROVED),
    graduatedCount: applied.filter((item) => item.graduated).length,
    nextTrackingRecordsCreatedCount: applied.filter(
      (item) => item.nextRecordCreated,
    ).length,
  };
}

/** How many evaluations ended in each classification. */
export function tallyClassifications(
  items: readonly PromotionEvaluationItem[],
): Pick<
  PromotionEvaluationRunResult,
  'eligibleCount' | 'notEligibleCount' | 'requiresDecisionCount'
> {
  const classifiedAs = (classification: PromotionClassification) =>
    items.filter(
      (item) => item.evaluation.effectiveClassification === classification,
    ).length;
  return {
    eligibleCount: classifiedAs(PromotionClassification.ELIGIBLE),
    notEligibleCount: classifiedAs(PromotionClassification.NOT_ELIGIBLE),
    requiresDecisionCount: classifiedAs(
      PromotionClassification.REQUIRES_DECISION,
    ),
  };
}
