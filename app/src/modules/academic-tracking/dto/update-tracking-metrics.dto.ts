import type { z } from 'zod';
import type { updateTrackingMetricsSchema } from '../schemas/update-tracking-metrics.schema.js';

export type UpdateTrackingMetricsDto = z.infer<
  typeof updateTrackingMetricsSchema
>;
