import type { z } from 'zod';
import type { createPlanSchema } from '../schemas/create-plan.schema.js';

export type CreatePlanDto = z.infer<typeof createPlanSchema>;
