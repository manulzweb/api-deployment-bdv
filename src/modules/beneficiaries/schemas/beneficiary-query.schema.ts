import { z } from 'zod';

import { beneficiaryResponseSchema } from './beneficiary-response.schema.js';

const queryInteger = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)
  .pipe(z.number().int());

export const beneficiaryQuerySchema = z.strictObject({
  search: z.string().trim().min(1).max(150).optional(),

  iesId: z.string().trim().min(1).optional(),

  programId: z.string().trim().min(1).optional(),

  status: beneficiaryResponseSchema.shape.status.optional(),

  cohortYear: queryInteger.pipe(z.number().min(1900).max(9999)).optional(),

  page: queryInteger.pipe(z.number().min(1).max(100000)).default(1),

  limit: queryInteger.pipe(z.number().min(1).max(100)).default(20),
});
