import type { z } from 'zod';
import type { createPeriodSchema } from '../schemas/create-period.schema.js';

export type CreatePeriodDto = z.infer<typeof createPeriodSchema>;
