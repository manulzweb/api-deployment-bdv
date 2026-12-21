import {
  RiskAggregation,
  RiskDimension as D,
  RiskLevel as L,
  RiskTrend,
  RuleOperator,
} from '../../../common/enums/index.js';
import type {
  Assessment,
  Indicator,
  RiskInputs,
  RiskRule,
  StoredAssessment,
} from '../risk.types.js';
import { indicatorKey, indicators } from '../schemas/risk-policy.schema.js';
import { criticalReasons } from './collect-signals.js';
import { baseline } from './risk-defaults.js';

const levels = [L.MINIMAL, L.LOW, L.MODERATE, L.HIGH];
const dimensions = [
  D.ACADEMIC,
  D.WELLBEING,
  D.LIFE_PROJECT,
  D.CONDONATION,
] as const;
const percent = 100;
const severity = (level: L) => levels.indexOf(level);
const scoreOf = (level: L) => (severity(level) * percent) / (levels.length - 1);
const rounded = (score: number) => Math.round(score * 100) / 100;

export function matches(
  actual: number,
  { operator, value }: RiskRule,
): boolean {
  switch (operator) {
    case RuleOperator.LT:
      return actual < value;
    case RuleOperator.LTE:
      return actual <= value;
    case RuleOperator.GT:
      return actual > value;
    case RuleOperator.GTE:
      return actual >= value;
    case RuleOperator.EQ:
      return actual === value;
    case RuleOperator.NEQ:
      return actual !== value;
  }
}

function worst(options: L[]): L {
  return options.reduce(
    (highest, level) => (severity(level) > severity(highest) ? level : highest),
    L.NO_DATA,
  );
}

/** Each layer overrides only indicators it defines. Support both legacy and API spellings. */
export function resolveRules(layers: RiskRule[][]): RiskRule[] {
  const byIndicator = new Map<string, RiskRule[]>();
  for (const layer of layers) {
    const seen = new Set<string>();
    for (const rule of layer) {
      const key = indicatorKey(rule.indicator);
      const valid: readonly string[] = indicators[rule.dimension];
      if (!valid.includes(key)) continue;
      if (!seen.has(key)) byIndicator.set(key, []);
      seen.add(key);
      byIndicator.get(key)?.push({ ...rule, indicator: key });
    }
  }
  return [...byIndicator.values()].flat();
}

function evaluateSignal(
  indicator: Indicator,
  actual: number,
  rules: RiskRule[],
) {
  const hits = rules.filter((rule) => matches(actual, rule));
  const level = hits.length ? worst(hits.map((rule) => rule.level)) : L.MINIMAL;
  return { indicator, actual, level, rules };
}

function dimensionResult(
  dimension: (typeof dimensions)[number],
  input: RiskInputs,
): Assessment {
  const details = indicators[dimension].flatMap((indicator) => {
    const actual = input.signals[indicator];
    if (actual === undefined) return [];
    const rules = input.rules.filter(
      (rule) => rule.dimension === dimension && rule.indicator === indicator,
    );
    return rules.length ? [evaluateSignal(indicator, actual, rules)] : [];
  });
  const level = worst(details.map((item) => item.level));
  return {
    dimension,
    level,
    score: level === L.NO_DATA ? null : rounded(scoreOf(level)),
    trend: null,
    appliedRules: {
      versionId: input.versionId,
      cutoffs: input.cutoffs,
      details,
    },
  };
}

function overallResult(parts: Assessment[], input: RiskInputs): Assessment {
  const { mode, weights } = input.policy;
  const contributions = parts.flatMap(({ dimension, level }) => {
    if (
      dimension === D.OVERALL ||
      level === L.NO_DATA ||
      weights[dimension] === 0
    )
      return [];
    return [{ dimension, level, weight: weights[dimension] }];
  });
  const weight = contributions.reduce((total, item) => total + item.weight, 0);
  const sum = contributions.reduce(
    (total, item) => total + item.weight * scoreOf(item.level),
    0,
  );
  const peak = worst(contributions.map((item) => item.level));
  const rules = input.rules.filter((rule) => rule.dimension === D.OVERALL);
  const critical = criticalReasons(input.signals);
  const appliedRules = {
    mode,
    weights,
    contributions,
    rules,
    // Omitted when empty, so unaffected students keep their stored snapshot.
    ...(critical.length && { critical }),
    versionId: input.versionId,
    cutoffs: input.cutoffs,
  };
  const empty = {
    dimension: D.OVERALL,
    level: L.NO_DATA,
    score: null,
    trend: null,
    appliedRules,
  };
  if (weight === 0) return empty;
  const score = rounded(
    mode === RiskAggregation.WORST ? scoreOf(peak) : sum / weight,
  );
  const level = overallLevel(mode, peak, score, rules);
  return { ...empty, level, score };
}

function overallLevel(
  mode: RiskAggregation,
  peak: L,
  score: number,
  rules: RiskRule[],
) {
  if (mode === RiskAggregation.WORST) return peak;
  if (rules.length) return evaluateSignal('score', score, rules).level;
  return (
    levels[Math.round((score * (levels.length - 1)) / percent)] ?? L.NO_DATA
  );
}

/** Newest row of each dimension among the ones of the period. */
export function latestOfPeriod(rows: StoredAssessment[], periodId: string) {
  const latest = new Map<D, StoredAssessment>();
  for (const row of rows)
    if (row.periodId === periodId && !latest.has(row.dimension))
      latest.set(row.dimension, row);
  return [...latest.values()];
}

function trend(level: L, prior?: L) {
  if (!prior || prior === L.NO_DATA || level === L.NO_DATA) return null;
  if (level === prior) return RiskTrend.STABLE;
  return severity(level) > severity(prior)
    ? RiskTrend.WORSENING
    : RiskTrend.IMPROVING;
}

/**
 * Calculate all four dimensions, then combine only the available ones.
 * `previous` holds what the trend compares with, newest first.
 */
export function calculateRisk(
  input: RiskInputs,
  previous: StoredAssessment[],
): Assessment[] {
  const resolved = { ...input, rules: resolveRules([baseline, input.rules]) };
  const parts = dimensions.map((dimension) =>
    dimensionResult(dimension, resolved),
  );
  return [...parts, overallResult(parts, resolved)].map((item) => {
    const prior = previous.find(
      (p) => p.dimension === item.dimension && p.level !== L.NO_DATA,
    );
    return { ...item, trend: trend(item.level, prior?.level) };
  });
}
