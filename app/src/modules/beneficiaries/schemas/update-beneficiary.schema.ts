import { createBeneficiarySchema } from './create-beneficiary.schema.js';

export const updateBeneficiarySchema = createBeneficiarySchema
  .pick({
    fullName: true,
    email: true,
    phone: true,
    originSchool: true,
    admissionDate: true,
  })
  .partial()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });
