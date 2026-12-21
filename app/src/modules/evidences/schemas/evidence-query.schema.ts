import { z } from 'zod';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';

export const evidenceQuerySchema = paginationSchema.extend({
  periodId: z.string().trim().min(1).max(64).optional(),
});
