import type { z } from 'zod';
import type {
  adjustPromotionEvaluationSchema,
  approvePromotionExceptionSchema,
  createPromotionExceptionSchema,
  evaluatePromotionsSchema,
  executePromotionsSchema,
  promotionDecisionEntrySchema,
  rejectPromotionExceptionSchema,
} from '../schemas/promotion-input.schema.js';

export type EvaluatePromotionsDto = z.infer<typeof evaluatePromotionsSchema>;
export type AdjustPromotionEvaluationDto = z.infer<
  typeof adjustPromotionEvaluationSchema
>;
export type CreatePromotionExceptionDto = z.infer<
  typeof createPromotionExceptionSchema
>;
export type ApprovePromotionExceptionDto = z.infer<
  typeof approvePromotionExceptionSchema
>;
export type RejectPromotionExceptionDto = z.infer<
  typeof rejectPromotionExceptionSchema
>;
export type PromotionDecisionEntryDto = z.infer<
  typeof promotionDecisionEntrySchema
>;
export type ExecutePromotionsDto = z.infer<typeof executePromotionsSchema>;
