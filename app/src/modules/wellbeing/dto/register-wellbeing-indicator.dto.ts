import type { z } from 'zod';
import type { registerWellbeingIndicatorSchema } from '../schemas/wellbeing-indicator.schema.js';

export type RegisterWellbeingIndicatorDto = z.infer<
  typeof registerWellbeingIndicatorSchema
>;
