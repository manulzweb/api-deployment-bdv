import type { z } from 'zod';
import type { updateIesSchema } from '../schemas/update-ies.schema.js';

export type UpdateIesDto = z.infer<typeof updateIesSchema>;
