import { z } from 'zod';
import {
  identifierSchema,
  reasonSchema,
} from '../../../common/schemas/text.schema.js';

/** Puts a PUBLISHED version in force for an IES, or one of its programs. */
export const createAssignmentSchema = z.strictObject({
  versionId: identifierSchema,
  fromPeriodId: identifierSchema,
  /** Omit it, or send null, for every program of the IES. */
  programId: identifierSchema.nullable().default(null),
  gradedRecords: z.enum(['KEEP', 'REQUEST_REVIEW']).optional(),
  reason: reasonSchema.nullable().default(null),
});
