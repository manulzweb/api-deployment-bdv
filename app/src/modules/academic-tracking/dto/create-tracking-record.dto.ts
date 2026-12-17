import type { z } from 'zod';
import type { createTrackingRecordSchema } from '../schemas/create-tracking-record.schema.js';

export type CreateTrackingRecordDto = z.infer<
  typeof createTrackingRecordSchema
>;
