import type { z } from 'zod';
import type { createIesSchema } from '../schemas/create-ies.schema.js';

export type CreateIesDto = z.infer<typeof createIesSchema>;
