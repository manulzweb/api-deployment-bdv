import type { z } from 'zod';
import type {
  activityCatalogItemResponseSchema,
  activityCatalogListResponseSchema,
} from '../schemas/activity-catalog-response.schema.js';

export type ActivityCatalogItemResponseDto = z.infer<
  typeof activityCatalogItemResponseSchema
>;
export type ActivityCatalogListResponseDto = z.infer<
  typeof activityCatalogListResponseSchema
>;
