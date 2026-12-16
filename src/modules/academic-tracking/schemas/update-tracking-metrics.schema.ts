import { z } from 'zod';
import {
  gradeInputValueSchema,
  percentInputValueSchema,
} from './decimal.schema.js';

const MAX_FAILED_SUBJECTS = 99;

const englishRecordInputSchema = z.strictObject({
  applies: z.boolean(),
  grade: gradeInputValueSchema.nullable().optional(),
  passed: z.boolean().nullable().optional(),
  languageLevel: z.string().trim().min(1).max(10).nullable().optional(),
});

export const updateTrackingMetricsSchema = z
  .strictObject({
    attendancePct: percentInputValueSchema.nullable().optional(),
    failedSubjects: z
      .int()
      .min(0)
      .max(MAX_FAILED_SUBJECTS)
      .nullable()
      .optional(),
    merits: z.string().trim().min(1).max(1000).nullable().optional(),
    observations: z.string().trim().min(1).max(2000).nullable().optional(),
    recommendations: z.string().trim().min(1).max(2000).nullable().optional(),
    englishRecord: englishRecordInputSchema.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });
