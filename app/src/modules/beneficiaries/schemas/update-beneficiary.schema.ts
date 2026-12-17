import { z } from 'zod';
import { createBeneficiarySchema } from './create-beneficiary.schema.js';

export const updateBeneficiarySchema = createBeneficiarySchema
  .pick({
    fullName: true,
    email: true,
    phone: true,
    sex: true,
    originSchool: true,
    admissionDate: true,
  })
  // Creation defaults sex, while an update must not synthesize a change
  // when the client sends an empty object.
  .extend({ sex: z.enum(['FEMALE', 'MALE', 'OTHER', 'NOT_REPORTED']) })
  .partial()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });
