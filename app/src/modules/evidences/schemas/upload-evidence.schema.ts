import { z } from 'zod';

/** Text fields of the multipart upload; the file travels in `file`. */
export const uploadEvidenceSchema = z.strictObject({
  planId: z.string().trim().min(1).max(64).optional(),
  /** Interview of the beneficiary in the same period (F8). */
  interviewId: z.string().trim().min(1).max(64).optional(),
  /** Tracking record of the beneficiary in the same period (F4). */
  trackingRecordId: z.string().trim().min(1).max(64).optional(),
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
