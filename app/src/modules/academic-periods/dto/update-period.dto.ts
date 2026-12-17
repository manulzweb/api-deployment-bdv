import type { z } from 'zod';
import type { updatePeriodSchema } from '../schemas/update-period.schema.js';

export type UpdatePeriodDto = z.infer<typeof updatePeriodSchema>;
