import type { z } from 'zod';
import type { periodIesQuerySchema } from '../schemas/period-ies-query.schema.js';

export type PeriodIesQueryDto = z.infer<typeof periodIesQuerySchema>;
