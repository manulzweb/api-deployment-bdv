import type { z } from 'zod';
import type {
  planDetailResponseSchema,
  planListResponseSchema,
  planSummaryResponseSchema,
} from '../schemas/plan-response.schema.js';

export type PlanSummaryResponseDto = z.infer<typeof planSummaryResponseSchema>;
export type PlanDetailResponseDto = z.infer<typeof planDetailResponseSchema>;
export type PlanListResponseDto = z.infer<typeof planListResponseSchema>;
