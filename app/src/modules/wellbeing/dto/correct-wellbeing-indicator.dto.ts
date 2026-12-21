import type { z } from 'zod';
import type { correctWellbeingIndicatorSchema } from '../schemas/wellbeing-indicator.schema.js';

export type CorrectWellbeingIndicatorDto = z.infer<
  typeof correctWellbeingIndicatorSchema
>;
