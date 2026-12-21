import type { PromotionResult } from '../enums/index.js';
import type { Transaction } from './transaction-runner.js';

export interface PromotionRiskEvaluationRequest {
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  promotionId: string;
  trackingRecordId: string | null;
  result: PromotionResult;
  previousSemester: number;
  newSemester: number;
}

/**
 * Port for updating beneficiary risk when a promotion outcome is recorded.
 */
export abstract class PromotionRiskEvaluator {
  abstract evaluatePromotionRisk(
    request: PromotionRiskEvaluationRequest,
    tx?: Transaction,
  ): Promise<void>;
}
