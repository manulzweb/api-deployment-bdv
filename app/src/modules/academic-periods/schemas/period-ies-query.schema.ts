import { z } from 'zod';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';

/** Query of GET /academic-periods/:periodId/ies. */
export const periodIesQuerySchema = paginationSchema.extend({
  /** `true` lists the IES whose closure request waits for an ADMIN. */
  pendingClosure: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
