import { z } from 'zod';

/** Text fields of the multipart upload; the file travels in `file`. */
export const uploadEvidenceSchema = z.strictObject({
  planId: z.string().trim().min(1).max(64).optional(),
  previousEvidenceId: z.uuid().optional(),
  periodId: z.string().trim().min(1).max(64),
  evidenceType: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .meta({ example: 'Grade certificate' }),
  description: z.string().trim().min(1).max(1000).optional(),
});
