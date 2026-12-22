import type { z } from 'zod';
import type {
  annulPlanSchema,
  closePlanSchema,
  closureSchema,
  reopenedClosureSchema,
  reopenPlanSchema,
} from '../schemas/closure.schema.js';
export type ClosePlanDto = z.infer<typeof closePlanSchema>;
export type ReopenPlanDto = z.infer<typeof reopenPlanSchema>;
export type AnnulPlanDto = z.infer<typeof annulPlanSchema>;
export type ClosureDto = z.infer<typeof closureSchema>;
export type ReopenedClosureDto = z.infer<typeof reopenedClosureSchema>;
