import type { z } from 'zod';
import type { returnTrackingRecordSchema } from '../schemas/return-tracking-record.schema.js';

export type ReturnTrackingRecordDto = z.infer<
  typeof returnTrackingRecordSchema
>;
