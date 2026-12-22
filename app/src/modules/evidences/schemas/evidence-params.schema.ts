import { z } from 'zod';

/** Id of the beneficiary that owns the evidences. */
export const evidenceBeneficiaryIdSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((value) => value.trim() === value, {
    message: 'Invalid beneficiary identifier.',
  });

/** Evidence ids are random UUIDs, so anything else is rejected at once. */
export const evidenceIdSchema = z.uuid();
