import { z } from 'zod';

export const beneficiaryIdSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim() === value, {
    message: 'Invalid beneficiary identifier.',
  });
