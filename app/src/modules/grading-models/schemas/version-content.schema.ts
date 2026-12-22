import { z } from 'zod';
import {
  AverageType,
  CutoffGradeType,
  EnglishMode,
  MissingCutoffPolicy,
  Periodicity,
  RiskDimension,
  RiskLevel,
  RuleOperator,
  SingleGradeMode,
} from '../../../common/enums/index.js';

/** Largest value of a `numeric(5,2)` column (scale, grades, weights). */
const MAX_GRADE_VALUE = 999.99;
/** Largest value of a `numeric(7,2)` column (rule thresholds). */
const MAX_RULE_VALUE = 99999.99;
/** Highest scale a program can use (functional design 4.2: 0-5, 0-10 or 0-100). */
const MAX_SCALE = 100;
const MAX_PERCENT = 100;
const MAX_DECIMALS = 2;
const MAX_FAILED_SUBJECTS = 99;
const MAX_PROMOTION_RULES = 5;
const MAX_RISK_RULES = 5;

const hasTwoDecimalsAtMost = (value: number): boolean =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

const decimalSchema = (min: number, max: number) =>
  z.number().min(min).max(max).refine(hasTwoDecimalsAtMost, {
    message: 'Must have at most two decimals.',
  });

const gradeValueSchema = decimalSchema(0, MAX_GRADE_VALUE);
const percentSchema = decimalSchema(0, MAX_PERCENT);
const indicatorSchema = z.string().trim().min(1).max(100);

export const componentInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(100).meta({ example: 'First cutoff' }),
  /** Only for weighted cutoffs or a weighted average. */
  weightPct: percentSchema
    .refine((value) => value > 0, { message: 'Must be greater than 0.' })
    .nullable()
    .default(null),
  required: z.boolean().default(true),
});

const cutoffConfigSchema = z.strictObject({
  gradeType: z.enum(CutoffGradeType),
  projectProgress: z.boolean().nullable().default(null),
  missingCutoffPolicy: z
    .enum(MissingCutoffPolicy)
    .default(MissingCutoffPolicy.EXCLUDE),
});

const singleGradeConfigSchema = z.strictObject({
  mode: z.enum(SingleGradeMode),
  /** Only for AVERAGE; omitted means null (an enum cannot default to null in OpenAPI). */
  averageType: z.enum(AverageType).nullable().optional(),
});

export const promotionRuleInputSchema = z.strictObject({
  indicator: indicatorSchema.meta({ example: 'failedSubjects' }),
  operator: z.enum(RuleOperator),
  value: decimalSchema(-MAX_RULE_VALUE, MAX_RULE_VALUE),
  blocking: z.boolean().default(true),
});

export const riskRuleInputSchema = z.strictObject({
  dimension: z.enum(RiskDimension),
  indicator: indicatorSchema.meta({ example: 'estimatedGrade' }),
  operator: z.enum(RuleOperator),
  value: decimalSchema(-MAX_RULE_VALUE, MAX_RULE_VALUE),
  level: z.enum(RiskLevel),
  weight: percentSchema.nullable().default(null),
});

/**
 * Scale, rules and structure of a version. The coherence between fields
 * (scale, model type, weights) is checked by `rules/version-content.rules.ts`.
 */
export const versionContentSchema = z.strictObject({
  scaleMin: z.number().min(0).max(0).meta({ example: 0 }),
  scaleMax: decimalSchema(0.01, MAX_SCALE).meta({ example: 5 }),
  decimals: z.int().min(0).max(MAX_DECIMALS).default(1),
  passingGrade: gradeValueSchema.meta({ example: 3 }),
  riskThreshold: gradeValueSchema.nullable().default(null),
  periodicity: z.enum(Periodicity),
  tracksAttendance: z.boolean().default(false),
  minAttendancePct: percentSchema.nullable().default(null),
  englishMode: z.enum(EnglishMode).default(EnglishMode.NOT_APPLICABLE),
  englishPassingGrade: gradeValueSchema.nullable().default(null),
  tracksMerits: z.boolean().default(false),
  tracksFailedSubjects: z.boolean().default(false),
  maxFailedSubjects: z
    .int()
    .min(0)
    .max(MAX_FAILED_SUBJECTS)
    .nullable()
    .default(null),
  cutoffConfig: cutoffConfigSchema.nullable().default(null),
  singleGradeConfig: singleGradeConfigSchema.nullable().default(null),
  /** Cutoffs or grades in order: the position is the index plus one. */
  components: z.array(componentInputSchema).min(1),
  promotionRules: z
    .array(promotionRuleInputSchema)
    .max(MAX_PROMOTION_RULES)
    .default([]),
  riskRules: z.array(riskRuleInputSchema).max(MAX_RISK_RULES).default([]),
});
