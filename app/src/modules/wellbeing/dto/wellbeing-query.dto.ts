import type { z } from 'zod';
import type {
  wellbeingHistoryQuerySchema,
  wellbeingRecordQuerySchema,
} from '../schemas/wellbeing-indicator.schema.js';

export type WellbeingRecordQueryDto = z.infer<
  typeof wellbeingRecordQuerySchema
>;
export type WellbeingHistoryQueryDto = z.infer<
  typeof wellbeingHistoryQuerySchema
>;
