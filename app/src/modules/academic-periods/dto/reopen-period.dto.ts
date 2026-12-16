import type { z } from 'zod';
import type { reopenPeriodSchema } from '../schemas/reopen-period.schema.js';

export type ReopenPeriodDto = z.infer<typeof reopenPeriodSchema>;
