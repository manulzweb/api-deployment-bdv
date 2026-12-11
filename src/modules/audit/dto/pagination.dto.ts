import type { z } from 'zod';
import type { paginationSchema } from '../schemas/pagination.schema.js';

export type PaginationDto = z.infer<typeof paginationSchema>;
