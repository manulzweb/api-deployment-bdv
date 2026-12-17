import type { z } from 'zod';
import type { updateProgramSchema } from '../schemas/update-program.schema.js';

export type UpdateProgramDto = z.infer<typeof updateProgramSchema>;
