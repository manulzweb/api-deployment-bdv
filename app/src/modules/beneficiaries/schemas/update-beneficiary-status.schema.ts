import { z } from 'zod';

import { beneficiaryResponseSchema } from './beneficiary-response.schema.js';

export const updateBeneficiaryStatusSchema = z.strictObject({
  status: beneficiaryResponseSchema.shape.status,

  reason: z.string().trim().min(1).max(500),

  effectiveDate: z.iso.date(),
});
