import type { z } from 'zod';
import type { paginationSchema } from '../schemas/pagination.schema.js';

/** `page` and `limit` of a paginated list. */
export type PaginationQueryDto = z.infer<typeof paginationSchema>;
