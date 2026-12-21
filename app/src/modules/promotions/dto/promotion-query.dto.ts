import type { z } from 'zod';
import type {
  promotionEvaluationQuerySchema,
  promotionExceptionQuerySchema,
  promotionQuerySchema,
} from '../schemas/promotion-query.schema.js';

export type PromotionEvaluationQueryDto = z.infer<
  typeof promotionEvaluationQuerySchema
>;
export type PromotionExceptionQueryDto = z.infer<
  typeof promotionExceptionQuerySchema
>;
export type PromotionQueryDto = z.infer<typeof promotionQuerySchema>;
