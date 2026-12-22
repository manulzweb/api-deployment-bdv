import { z } from 'zod';
import { cohortYearSchema } from './cohort-year.schema.js';

/** Length of the `email` column of the tenant `beneficiaries` table. */
const MAX_EMAIL_LENGTH = 254;

export const createBeneficiarySchema = z.strictObject({
  fullName: z.string().trim().min(1).max(150),

  documentNumber: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .overwrite((value) =>
      /^\d{1,3}(?:\.\d{3})+$/.test(value) ? value.replaceAll('.', '') : value,
    ),

  email: z.email().max(MAX_EMAIL_LENGTH),

  phone: z.string().regex(/^\+?[0-9]{7,15}$/),

  sex: z
    .enum(['FEMALE', 'MALE', 'OTHER', 'NOT_REPORTED'])
    .default('NOT_REPORTED'),

  originSchool: z.string().trim().min(1).max(200),

  iesId: z.string().trim().min(1),

  programId: z.string().trim().min(1),

  currentSemester: z.number().int().min(1),

  admissionDate: z.iso.date(),

  cohortYear: cohortYearSchema,
});
