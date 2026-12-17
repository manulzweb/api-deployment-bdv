import type { z } from 'zod';
import type { extendDeadlineSchema } from '../schemas/extend-deadline.schema.js';

export type ExtendDeadlineDto = z.infer<typeof extendDeadlineSchema>;
