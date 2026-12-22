import { z } from 'zod';
import {
  RiskAggregation,
  RiskDimension,
  RiskLevel,
  RuleOperator,
} from '../../../common/enums/index.js';

export const indicators = {
  ACADEMIC: [
    'grade',
    'estimated_grade',
    'final_grade',
    'normalized_grade',
    'attendance_pct',
    'failed_subjects',
    'english_passed',
    'pass_rate',
    'failed',
    'at_risk',
    'not_promoted',
  ],
  WELLBEING: [
    'self_report',
    'physical_health',
    'emotional_social',
    'wellbeing',
    'interviews',
  ],
  LIFE_PROJECT: ['goals_motivation', 'action_plan', 'life_project'],
  CONDONATION: ['plan_status', 'hours_pct', 'approved_evidence', 'rejections'],
  OVERALL: ['score'],
} as const;
/** Rules may spell an indicator in camelCase or snake_case. */
export const indicatorKey = (indicator: string): string =>
  indicator.replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase());

const percentage = z.number().min(0).max(100);
export const ruleSchema = z.strictObject({
  dimension: z.enum(RiskDimension),
  indicator: z.string().trim().min(1).max(100),
  operator: z.enum(RuleOperator),
  value: z.number().min(-99999.99).max(99999.99),
  level: z.enum(RiskLevel).exclude(['NO_DATA']),
  weight: percentage.nullable().optional(),
});

const weights = z
  .strictObject({
    ACADEMIC: percentage,
    WELLBEING: percentage,
    LIFE_PROJECT: percentage,
    CONDONATION: percentage,
  })
  .refine(
    (map) =>
      Math.abs(Object.values(map).reduce((a, b) => a + b, 0) - 100) < 0.000001,
    'Dimension weights must add up to 100.',
  );

export const riskPolicySchema = z
  .strictObject({
    mode: z.enum(RiskAggregation),
    weights,
    rules: z.array(ruleSchema.omit({ weight: true })).max(100),
  })
  .superRefine(({ rules }, ctx) => {
    const keys = new Set<string>();
    for (const [index, rule] of rules.entries()) {
      const allowed: readonly string[] = indicators[rule.dimension];
      if (!allowed.includes(rule.indicator))
        ctx.addIssue({
          code: 'custom',
          path: ['rules', index, 'indicator'],
          message: 'Unknown indicator for this dimension.',
        });
      const key = [
        rule.dimension,
        rule.indicator,
        rule.operator,
        rule.value,
      ].join('/');
      if (keys.has(key))
        ctx.addIssue({
          code: 'custom',
          path: ['rules', index],
          message: 'Duplicate threshold.',
        });
      keys.add(key);
    }
  });
