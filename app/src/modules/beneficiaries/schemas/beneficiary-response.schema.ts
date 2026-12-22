import { z } from 'zod';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
} from '../../../common/enums/index.js';
import { createBeneficiarySchema } from './create-beneficiary.schema.js';

export const beneficiaryResponseSchema = createBeneficiarySchema.extend({
  id: z.string().min(1),

  status: z.enum(BeneficiaryStatus),

  /** What led to the status; `null` while ACTIVE. */
  statusCause: z.enum(BeneficiaryStatusCause).nullable(),

  createdAt: z.iso.datetime(),

  updatedAt: z.iso.datetime(),
});
