import { z } from 'zod';

import { beneficiaryResponseSchema } from './beneficiary-response.schema.js';

export const beneficiaryListResponseSchema = z.strictObject({
  data: z.array(beneficiaryResponseSchema),

  pagination: z.strictObject({
    page: z.number().int().min(1),
    limit: z.number().int().min(1).max(100),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
  }),
});
