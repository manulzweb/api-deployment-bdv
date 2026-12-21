import {
  BeneficiaryStatus,
  RiskAggregation,
  RiskDimension as D,
  RiskLevel as L,
  RuleOperator as Op,
} from '../../../common/enums/index.js';
import type { Indicator, RiskPolicy, RiskRule } from '../risk.types.js';

/** Beneficiary statuses whose risk is followed, by the queue and by hand. */
export const RISK_TRACKED_STATUSES: readonly BeneficiaryStatus[] = [
  BeneficiaryStatus.ACTIVE,
  BeneficiaryStatus.DEFERRED,
  BeneficiaryStatus.SUSPENDED,
];

/** Rejected condonation reports of a plan. */
const REJECTIONS_HIGH = 2;
const REJECTIONS_MODERATE = 1;
// Provisional: the functional design sets no band for interviews.
const INTERVIEWS_MODERATE = 3;
const INTERVIEWS_LOW = 1;

export const initialPolicy: RiskPolicy = {
  mode: RiskAggregation.WORST,
  weights: { ACADEMIC: 25, WELLBEING: 25, LIFE_PROJECT: 25, CONDONATION: 25 },
  rules: [],
};

function below(
  dimension: D,
  indicator: Indicator,
  limits: [number, number, number],
): RiskRule[] {
  const [high, moderate, low] = limits;
  return [
    { dimension, indicator, operator: Op.LT, value: high, level: L.HIGH },
    {
      dimension,
      indicator,
      operator: Op.LT,
      value: moderate,
      level: L.MODERATE,
    },
    { dimension, indicator, operator: Op.LT, value: low, level: L.LOW },
  ];
}

function severity(dimension: D, indicator: Indicator): RiskRule[] {
  return [
    { dimension, indicator, operator: Op.GTE, value: 3, level: L.HIGH },
    { dimension, indicator, operator: Op.GTE, value: 2, level: L.MODERATE },
    { dimension, indicator, operator: Op.GTE, value: 1, level: L.LOW },
  ];
}

function atLeast(
  dimension: D,
  indicator: Indicator,
  bands: [number, Exclude<L, L.NO_DATA>][],
): RiskRule[] {
  return bands.map(([value, level]) => ({
    dimension,
    indicator,
    operator: Op.GTE,
    value,
    level,
  }));
}

/** Provisional bands. A configured indicator replaces its entire fallback band. */
export const baseline: RiskRule[] = [
  ...below(D.ACADEMIC, 'normalized_grade', [64, 76, 90]),
  ...below(D.ACADEMIC, 'attendance_pct', [60, 80, 90]),
  ...below(D.ACADEMIC, 'pass_rate', [60, 80, 100]),
  {
    dimension: D.ACADEMIC,
    indicator: 'failed_subjects',
    operator: Op.GTE,
    value: 2,
    level: L.HIGH,
  },
  {
    dimension: D.ACADEMIC,
    indicator: 'failed_subjects',
    operator: Op.GTE,
    value: 1,
    level: L.MODERATE,
  },
  {
    dimension: D.ACADEMIC,
    indicator: 'english_passed',
    operator: Op.EQ,
    value: 0,
    level: L.MODERATE,
  },
  {
    dimension: D.ACADEMIC,
    indicator: 'failed',
    operator: Op.EQ,
    value: 1,
    level: L.HIGH,
  },
  {
    dimension: D.ACADEMIC,
    indicator: 'at_risk',
    operator: Op.EQ,
    value: 1,
    level: L.MODERATE,
  },
  {
    dimension: D.ACADEMIC,
    indicator: 'not_promoted',
    operator: Op.EQ,
    value: 1,
    level: L.HIGH,
  },
  ...severity(D.WELLBEING, 'self_report'),
  ...atLeast(D.WELLBEING, 'interviews', [
    [INTERVIEWS_MODERATE, L.MODERATE],
    [INTERVIEWS_LOW, L.LOW],
  ]),
  ...below(D.WELLBEING, 'wellbeing', [2, 3, 4]),
  ...below(D.LIFE_PROJECT, 'life_project', [2, 3, 4]),
  ...severity(D.CONDONATION, 'plan_status'),
  ...atLeast(D.CONDONATION, 'rejections', [
    [REJECTIONS_HIGH, L.HIGH],
    [REJECTIONS_MODERATE, L.MODERATE],
  ]),
  ...below(D.CONDONATION, 'hours_pct', [50, 75, 100]),
  {
    dimension: D.CONDONATION,
    indicator: 'approved_evidence',
    operator: Op.EQ,
    value: 0,
    level: L.MODERATE,
  },
];
