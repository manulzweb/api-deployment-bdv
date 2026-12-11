import { z } from 'zod';
import { createBeneficiarySchema } from './create-beneficiary.schema.js';

export const beneficiaryResponseSchema = createBeneficiarySchema.extend({
  id: z.string().min(1),

  status: z.enum([
    'ACTIVE',
    'DEFERRED',
    'SUSPENDED',
    'BENEFIT_LOST',
    'WITHDRAWN',
    'GRADUATED',
    'CONDONED',
  ]),

  createdAt: z.iso.datetime(),

  updatedAt: z.iso.datetime(),
});
