import type { z } from 'zod';
import type { evaluatePlanSchema } from '../schemas/evaluate-plan.schema.js';

export type EvaluatePlanDto = z.infer<typeof evaluatePlanSchema>;
