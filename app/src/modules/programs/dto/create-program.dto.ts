import type { z } from 'zod';
import type { createProgramSchema } from '../schemas/create-program.schema.js';

export type CreateProgramDto = z.infer<typeof createProgramSchema>;
