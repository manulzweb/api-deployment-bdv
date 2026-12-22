import type { z } from 'zod';
import type { planQuerySchema } from '../schemas/plan-query.schema.js';

export type PlanQueryDto = z.infer<typeof planQuerySchema>;
