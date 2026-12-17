import type { z } from 'zod';
import type { trackingConsolidatedQuerySchema } from '../schemas/tracking-consolidated-query.schema.js';

export type TrackingConsolidatedQueryDto = z.infer<
  typeof trackingConsolidatedQuerySchema
>;
