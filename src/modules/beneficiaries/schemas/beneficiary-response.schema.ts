import { z } from 'zod';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { createBeneficiarySchema } from './create-beneficiary.schema.js';

export const beneficiaryResponseSchema = createBeneficiarySchema.extend({
  id: z.string().min(1),

  status: z.enum(BeneficiaryStatus),

  createdAt: z.iso.datetime(),

  updatedAt: z.iso.datetime(),
});
