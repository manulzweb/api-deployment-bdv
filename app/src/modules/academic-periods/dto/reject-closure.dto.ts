import type { z } from 'zod';
import type { rejectClosureSchema } from '../schemas/reject-closure.schema.js';

export type RejectClosureDto = z.infer<typeof rejectClosureSchema>;
