import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';
export const closePlanSchema = z.strictObject({
  reason: reasonSchema,
  requirementsVerified: z.literal(true),
});
export const closureSchema = z.strictObject({
  planId: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  approvedById: z.string(),
  issuedAt: z.iso.datetime(),
  reason: z.string(),
  /** Closing keeps the status and records the cause CONDONATION. */
  status: z.literal('GRADUATED'),
  cause: z.literal('CONDONATION'),
});
