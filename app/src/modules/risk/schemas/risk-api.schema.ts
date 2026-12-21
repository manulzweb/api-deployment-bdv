import { z } from 'zod';
import {
  RiskDimension,
  RiskLevel,
  RiskTrend,
} from '../../../common/enums/index.js';
import {
  identifierSchema,
  reasonSchema,
} from '../../../common/schemas/text.schema.js';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { riskPolicySchema, ruleSchema } from './risk-policy.schema.js';

export const riskHistoryQuery = paginationSchema.extend({
  periodId: identifierSchema.optional(),
  dimension: z.enum(RiskDimension).optional(),
});
export const recalculateSchema = z.strictObject({ reason: reasonSchema });
export const configureRiskSchema = z.strictObject({
  policy: riskPolicySchema,
  reason: reasonSchema,
});

export const assessmentSchema = z.strictObject({
  id: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  dimension: z.enum(RiskDimension),
  level: z.enum(RiskLevel),
  trend: z.enum(RiskTrend).nullable(),
  score: z.number().nullable(),
  calculatedAt: z.iso.datetime(),
  appliedRules: z
    .union([z.record(z.string(), z.unknown()), z.array(z.unknown())])
    .nullable(),
});
export const currentRiskSchema = z.strictObject({
  beneficiaryId: z.string(),
  periodId: z.string(),
  assessments: z.array(assessmentSchema),
});
export const riskHistorySchema = pageResponseSchema(assessmentSchema);
export const policiesSchema = z.strictObject({
  baseline: z.array(ruleSchema),
  global: riskPolicySchema,
  local: riskPolicySchema.nullable(),
});
export const queuedSchema = z.strictObject({
  queued: z.number().int().nonnegative(),
});
