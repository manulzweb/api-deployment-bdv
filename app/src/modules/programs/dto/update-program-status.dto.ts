import type { z } from 'zod';
import type { updateProgramStatusSchema } from '../schemas/update-program-status.schema.js';

export type UpdateProgramStatusDto = z.infer<typeof updateProgramStatusSchema>;
