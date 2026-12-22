import { z } from 'zod';
import type { AuthUser } from '../../../common/decorators/auth-user.js';
import {
  RiskAggregation,
  RiskDimension,
  RiskLevel,
} from '../../../common/enums/index.js';
import { canViewWellbeingDetail } from '../../../common/guards/wellbeing-access.js';
import { matches } from '../rules/calculate-risk.js';
import type { StoredAssessment } from '../risk.types.js';
import { explanationSchema } from '../schemas/risk-api.schema.js';
import { ruleSchema } from '../schemas/risk-policy.schema.js';

const dimensionRules = z.object({
  details: z
    .array(
      z.object({
        indicator: z.string(),
        actual: z.number(),
        level: z.enum(RiskLevel),
        rules: z.array(ruleSchema),
      }),
    )
    .default([]),
});
const overallRules = z.object({
  mode: z.enum(RiskAggregation).nullable().default(null),
  contributions: z
    .array(
      z.object({
        dimension: z.enum(RiskDimension),
        level: z.enum(RiskLevel),
        weight: z.number(),
      }),
    )
    .default([]),
  critical: z.array(z.string()).default([]),
});

function toIndicators({ appliedRules }: StoredAssessment) {
  return dimensionRules
    .parse(appliedRules)
    .details.map(({ rules, ...detail }) => {
      const hit = rules.find(
        (rule) => rule.level === detail.level && matches(detail.actual, rule),
      );
      const rule = hit
        ? { operator: hit.operator, value: hit.value, level: hit.level }
        : null;
      return { ...detail, rule };
    });
}

/** Dimensions whose indicator values are restricted data (decision D-4). */
const RESTRICTED_DIMENSIONS: readonly RiskDimension[] = [
  RiskDimension.WELLBEING,
  RiskDimension.LIFE_PROJECT,
];

export const RiskExplanationMapper = {
  /**
   * `rows` are the latest assessments of one period, with the overall one.
   * The supervisor gets the level and score of every dimension, but no
   * indicators of the restricted ones.
   */
  toResponse(rows: StoredAssessment[], user: Pick<AuthUser, 'role'>) {
    const detailed = canViewWellbeingDetail(user);
    const overall = rows.find((row) => row.dimension === RiskDimension.OVERALL);
    const { mode, contributions, critical } = overallRules.parse(
      overall?.appliedRules ?? {},
    );
    const dimensions = rows
      .filter((row) => row.dimension !== RiskDimension.OVERALL)
      .map((row) => ({
        dimension: row.dimension,
        level: row.level,
        score: row.score,
        ...((detailed || !RESTRICTED_DIMENSIONS.includes(row.dimension)) && {
          indicators: toIndicators(row),
        }),
      }))
      .sort((a, b) => a.dimension.localeCompare(b.dimension));
    return explanationSchema.parse({
      beneficiaryId: rows[0]?.beneficiaryId,
      periodId: rows[0]?.periodId,
      calculatedAt: overall?.calculatedAt.toISOString(),
      overall: {
        level: overall?.level,
        score: overall?.score,
        mode,
        contributions,
        criticalReasons: critical,
      },
      dimensions,
    });
  },
};
