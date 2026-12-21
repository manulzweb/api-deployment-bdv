import type { z } from 'zod';
import type { reviewPlanSchema } from '../schemas/review-plan.schema.js';

export type ReviewPlanDto = z.infer<typeof reviewPlanSchema>;
