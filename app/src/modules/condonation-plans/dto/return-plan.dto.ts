import type { z } from 'zod';
import type {
  returnPlanSchema,
  submitCorrectionSchema,
} from '../schemas/return-plan.schema.js';

export type ReturnPlanDto = z.infer<typeof returnPlanSchema>;
export type SubmitCorrectionDto = z.infer<typeof submitCorrectionSchema>;
