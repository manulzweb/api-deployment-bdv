import { z } from 'zod';
import { BeneficiaryStatusCause } from '../../../common/enums/index.js';
import { isCauseOf } from '../rules/status-transitions.js';

import { beneficiaryResponseSchema } from './beneficiary-response.schema.js';

export const updateBeneficiaryStatusSchema = z
  .strictObject({
    status: beneficiaryResponseSchema.shape.status,

    /** Required for every status but ACTIVE, which has no cause. */
    cause: z.enum(BeneficiaryStatusCause).optional(),

    reason: z.string().trim().min(1).max(500),

    effectiveDate: z.iso.date(),
  })
  .refine(({ status, cause }) => isCauseOf(status, cause ?? null), {
    path: ['cause'],
    message:
      'SUSPENDED takes SUSPENSION or DEFERRAL, WITHDRAWN takes WITHDRAWAL or BENEFIT_LOSS, GRADUATED takes GRADUATION; ACTIVE takes no cause.',
  });
