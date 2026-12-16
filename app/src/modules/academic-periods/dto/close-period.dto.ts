import type { z } from 'zod';
import type { closePeriodSchema } from '../schemas/close-period.schema.js';

export type ClosePeriodDto = z.infer<typeof closePeriodSchema>;
