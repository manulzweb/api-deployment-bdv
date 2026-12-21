import type { z } from 'zod';
import type {
  closePlanSchema,
  closureSchema,
} from '../schemas/closure.schema.js';
export type ClosePlanDto = z.infer<typeof closePlanSchema>;
export type ClosureDto = z.infer<typeof closureSchema>;
