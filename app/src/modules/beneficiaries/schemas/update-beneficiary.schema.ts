import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';
import { createBeneficiarySchema } from './create-beneficiary.schema.js';

export const updateBeneficiarySchema = createBeneficiarySchema
  .pick({
    fullName: true,
    email: true,
    phone: true,
    sex: true,
    originSchool: true,
    admissionDate: true,
    currentSemester: true,
    programId: true,
  })
  // Creation defaults sex, while an update must not synthesize a change
  // when the client sends an empty object.
  .extend({
    sex: z.enum(['FEMALE', 'MALE', 'OTHER', 'NOT_REPORTED']),
    reason: reasonSchema,
  })
  .partial()
  .refine(
    ({ reason: _reason, ...data }) =>
      Object.values(data).some((value) => value !== undefined),
    {
      message: 'At least one field must be provided.',
    },
  )
  .refine(
    ({ programId, currentSemester, reason }) =>
      (programId === undefined && currentSemester === undefined) ||
      Boolean(reason),
    { path: ['reason'], message: 'Enrollment corrections require a reason.' },
  );
