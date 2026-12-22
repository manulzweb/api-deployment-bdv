import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';
import {
  gradeInputValueSchema,
  percentInputValueSchema,
} from './decimal.schema.js';

export const correctCutoffGradeSchema = z.strictObject({
  grade: gradeInputValueSchema.nullable().optional(),
  cumulativeGrade: gradeInputValueSchema.nullable().optional(),
  progressPct: percentInputValueSchema.nullable().optional(),
  gradedOn: z.iso.date().nullable().optional(),
  notGraded: z.boolean().optional(),
  notGradedReason: z.string().trim().min(1).max(500).nullable().optional(),
  notes: z.string().trim().min(1).max(1000).nullable().optional(),
  observations: z.string().trim().min(1).max(2000).optional(),
  correctionReason: reasonSchema,
});
