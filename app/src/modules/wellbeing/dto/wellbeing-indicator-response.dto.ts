import type { z } from 'zod';
import type {
  wellbeingIndicatorPageResponseSchema,
  wellbeingIndicatorResponseSchema,
} from '../schemas/wellbeing-indicator-response.schema.js';

export type WellbeingIndicatorResponseDto = z.infer<
  typeof wellbeingIndicatorResponseSchema
>;
export type WellbeingIndicatorPageResponseDto = z.infer<
  typeof wellbeingIndicatorPageResponseSchema
>;
