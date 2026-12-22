import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';
export const closePlanSchema = z.strictObject({
  reason: reasonSchema,
  requirementsVerified: z.literal(true),
});
/** Reopening a closure and annulling a plan both need a reason. */
export const reopenPlanSchema = z.strictObject({ reason: reasonSchema });
export const annulPlanSchema = z.strictObject({ reason: reasonSchema });
export const closureSchema = z.strictObject({
  planId: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  approvedById: z.string(),
  issuedAt: z.iso.datetime(),
  reason: z.string(),
  /** Hours executed and committed, and accepted evidences, when it closed. */
  completedHours: z.number(),
  committedHours: z.number(),
  acceptedEvidences: z.number().int(),
  /** Closing keeps the status and records the cause CONDONATION. */
  status: z.literal('GRADUATED'),
  cause: z.literal('CONDONATION'),
});
export const reopenedClosureSchema = z.strictObject({
  planId: z.string(),
  beneficiaryId: z.string(),
  reopenedById: z.string(),
  reopenedAt: z.iso.datetime(),
  reason: z.string(),
  /** Reopening returns the cause of the graduate to GRADUATION. */
  status: z.literal('GRADUATED'),
  cause: z.literal('GRADUATION'),
});
