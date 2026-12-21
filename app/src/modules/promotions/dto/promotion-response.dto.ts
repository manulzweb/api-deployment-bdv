import type { z } from 'zod';
import type {
  promotionEvaluationItemResponseSchema,
  promotionEvaluationListResponseSchema,
  promotionEvaluationRunResponseSchema,
  promotionExceptionItemResponseSchema,
  promotionExceptionListResponseSchema,
  promotionExecutionResponseSchema,
  promotionItemResponseSchema,
  promotionListResponseSchema,
} from '../schemas/promotion-response.schema.js';

export type PromotionEvaluationItemResponseDto = z.infer<
  typeof promotionEvaluationItemResponseSchema
>;
export type PromotionEvaluationListResponseDto = z.infer<
  typeof promotionEvaluationListResponseSchema
>;
export type PromotionEvaluationRunResponseDto = z.infer<
  typeof promotionEvaluationRunResponseSchema
>;
export type PromotionExceptionItemResponseDto = z.infer<
  typeof promotionExceptionItemResponseSchema
>;
export type PromotionExceptionListResponseDto = z.infer<
  typeof promotionExceptionListResponseSchema
>;
export type PromotionItemResponseDto = z.infer<
  typeof promotionItemResponseSchema
>;
export type PromotionListResponseDto = z.infer<
  typeof promotionListResponseSchema
>;
export type PromotionExecutionResponseDto = z.infer<
  typeof promotionExecutionResponseSchema
>;
