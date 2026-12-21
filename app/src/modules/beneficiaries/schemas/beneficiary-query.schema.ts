import { z } from 'zod';
import { cohortYearSchema } from './cohort-year.schema.js';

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

  inactiveOnly: z.literal('true').optional(),
  sortBy: z
    .enum(['institution', 'program', 'semester', 'cohortYear'])
    .optional(),
  direction: z.enum(['asc', 'desc']).optional(),
  status: beneficiaryResponseSchema.shape.status.optional(),

  sex: beneficiaryResponseSchema.shape.sex.removeDefault().optional(),

  cohortYear: queryInteger.pipe(cohortYearSchema).optional(),

  page: queryInteger.pipe(z.number().min(1).max(100000)).default(1),

  limit: queryInteger.pipe(z.number().min(1).max(100)).default(20),
});
