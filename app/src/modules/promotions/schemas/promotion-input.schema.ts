import { z } from 'zod';
import { PromotionClassification } from '../../../common/enums/index.js';
import {
  identifierSchema,
  reasonSchema,
} from '../../../common/schemas/text.schema.js';

export const evaluatePromotionsSchema = z.strictObject({
  periodId: identifierSchema,
  iesId: identifierSchema.optional(),
  beneficiaryIds: z.array(identifierSchema).min(1).max(200).optional(),
});

export const adjustPromotionEvaluationSchema = z.strictObject({
  classification: z.enum(PromotionClassification),
  reason: reasonSchema,
});

export const createPromotionExceptionSchema = z.strictObject({
  evaluationId: identifierSchema,
  reason: reasonSchema,
});

export const approvePromotionExceptionSchema = z.strictObject({
  comment: reasonSchema.optional(),
});

export const rejectPromotionExceptionSchema = z.strictObject({
  reason: reasonSchema,
});

export const promotionDecisionEntrySchema = z.strictObject({
  beneficiaryId: identifierSchema,
  decision: z.enum(['PROMOTE', 'NOT_PROMOTE']),
  notes: reasonSchema.optional(),
});

export const executePromotionsSchema = z.strictObject({
  periodId: identifierSchema,
  iesId: identifierSchema.optional(),
  targetPeriodId: identifierSchema.optional(),
  beneficiaryIds: z.array(identifierSchema).min(1).max(200).optional(),
  decisions: z.array(promotionDecisionEntrySchema).max(200).optional(),
  notes: reasonSchema.optional(),
});
