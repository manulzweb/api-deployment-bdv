import type { z } from 'zod';
import type { periodQuerySchema } from '../schemas/period-query.schema.js';

export type PeriodQueryDto = z.infer<typeof periodQuerySchema>;
