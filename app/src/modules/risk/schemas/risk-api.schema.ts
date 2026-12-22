import { z } from 'zod';
import {
  RiskAggregation,
  RiskDimension,
  RiskLevel,
  RiskTrend,
  RuleOperator,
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
export const explanationQuery = z.strictObject({ periodId: identifierSchema });
const level = z.enum(RiskLevel);
export const explanationSchema = z.strictObject({
  beneficiaryId: z.string(),
  periodId: z.string(),
  calculatedAt: z.iso.datetime(),
  overall: z.strictObject({
    level,
    score: z.number().nullable(),
    mode: z.enum(RiskAggregation).nullable(),
    contributions: z.array(
      z.strictObject({
        dimension: z.enum(RiskDimension),
        level,
        weight: z.number(),
      }),
    ),
    criticalReasons: z.array(z.string()),
  }),
  dimensions: z.array(
    z.strictObject({
      dimension: z.enum(RiskDimension),
      level,
      score: z.number().nullable(),
      /** Omitted for wellbeing and life project when the user is a supervisor. */
      indicators: z
        .array(
          z.strictObject({
            indicator: z.string(),
            actual: z.number(),
            level,
            /** Threshold that set the level; null when none matched. */
            rule: z
              .strictObject({
                operator: z.enum(RuleOperator),
                value: z.number(),
                level,
              })
              .nullable(),
          }),
        )
        .optional(),
    }),
  ),
});
export const policiesSchema = z.strictObject({
  baseline: z.array(ruleSchema),
  global: riskPolicySchema,
  local: riskPolicySchema.nullable(),
});
export const queuedSchema = z.strictObject({
  queued: z.number().int().nonnegative(),
});
