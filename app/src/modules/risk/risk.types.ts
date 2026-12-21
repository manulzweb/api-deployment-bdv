import type { z } from 'zod';
import type {
  RiskDimension,
  RiskLevel,
  RiskTrend,
} from '../../common/enums/index.js';
import type {
  indicators,
  riskPolicySchema,
  ruleSchema,
} from './schemas/risk-policy.schema.js';

export type RiskPolicy = z.infer<typeof riskPolicySchema>;
export type RiskRule = z.infer<typeof ruleSchema>;
export type Indicator = (typeof indicators)[RiskDimension][number];
export type Signals = Partial<Record<Indicator, number>>;
export interface RiskTarget {
  iesId: string;
  beneficiaryId: string;
  periodId: string;
}
export interface Assessment {
  dimension: RiskDimension;
  level: RiskLevel;
  score: number | null;
  trend: RiskTrend | null;
  appliedRules: object;
}
export interface StoredAssessment extends Assessment {
  id: string;
  beneficiaryId: string;
  periodId: string;
  calculatedAt: Date;
}
export interface RiskInputs {
  signals: Signals;
  versionId: string | null;
  cutoffs?: number;
  policy: RiskPolicy;
  rules: RiskRule[];
}
