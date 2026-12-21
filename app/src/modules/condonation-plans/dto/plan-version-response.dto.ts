import type { z } from 'zod';
import type {
  planVersionListResponseSchema,
  planVersionResponseSchema,
} from '../schemas/plan-version-response.schema.js';

export type PlanVersionResponseDto = z.infer<typeof planVersionResponseSchema>;
export type PlanVersionListResponseDto = z.infer<
  typeof planVersionListResponseSchema
>;
