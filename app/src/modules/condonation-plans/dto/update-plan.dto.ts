import type { z } from 'zod';
import type { updatePlanSchema } from '../schemas/update-plan.schema.js';

export type UpdatePlanDto = z.infer<typeof updatePlanSchema>;
