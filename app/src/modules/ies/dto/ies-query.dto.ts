import type { z } from 'zod';
import type { iesQuerySchema } from '../schemas/ies-query.schema.js';

export type IesQueryDto = z.infer<typeof iesQuerySchema>;
