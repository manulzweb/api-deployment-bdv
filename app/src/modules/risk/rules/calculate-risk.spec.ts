import { describe, it, expect } from 'vitest';
import {
  RiskDimension as D,
  RiskLevel as L,
  RuleOperator as Op,
  RiskAggregation,
  RiskTrend,
} from '../../../common/enums/index.js';
import { calculateRisk, resolveRules } from './calculate-risk.js';
import { initialPolicy } from './risk-defaults.js';
import { riskPolicySchema } from '../schemas/risk-policy.schema.js';
import type { RiskRule, RiskInputs, Signals } from '../risk.types.js';

function results(signals: Signals, overrides: Partial<RiskInputs> = {}) {
  return calculateRisk(
    { signals, versionId: 'v', policy: initialPolicy, rules: [], ...overrides },
    [],
  );
}
const rule: RiskRule = {
  dimension: D.ACADEMIC,
  indicator: 'normalized_grade',
  value: 70,
  level: L.HIGH,
  operator: Op.LT,
};
describe('Risk assessments', () => {
  it('leaves all five dimensions without a score if no input is available', () => {
    const rows = results({});
    expect(rows).toHaveLength(5);
    for (const row of rows)
      expect(row).toMatchObject({ level: L.NO_DATA, score: null, trend: null });
  });
  it.each([
    [0, L.HIGH],
    [63.99, L.HIGH],
    [64, L.MODERATE],
    [75.99, L.MODERATE],
    [76, L.LOW],
    [90, L.MINIMAL],
    [100, L.MINIMAL],
  ] as const)('classifies a normalized grade of %s', (grade, level) => {
    const rows = results({ normalized_grade: grade });
    expect(rows[0].level).toBe(level);
    expect(rows.at(-1)?.level).toBe(level);
  });
  it.each([
    [Op.LT, 69],
    [Op.LTE, 70],
    [Op.GT, 71],
    [Op.GTE, 70],
    [Op.EQ, 70],
    [Op.NEQ, 71],
  ] as const)('supports %s comparisons', (operator, value) => {
    expect(
      results(
        { normalized_grade: value },
        { rules: [{ ...rule, operator }] },
      )[0].level,
    ).toBe(L.HIGH);
  });
  it('uses the worst applicable level, regardless of rule order', () => {
    const less: RiskRule = { ...rule, value: 80, level: L.LOW };
    for (const rules of [
      [rule, less],
      [less, rule],
    ]) {
      expect(results({ normalized_grade: 65 }, { rules })[0].level).toBe(
        L.HIGH,
      );
    }
  });
  it('overrides only the configured indicator, including camel case legacy fields', () => {
    const other = { ...rule, indicator: 'estimatedGrade' };
    const local = { ...rule, value: 55 };
    expect(resolveRules([[rule, other], [local]])).toEqual([
      local,
      { ...other, indicator: 'estimated_grade' },
    ]);
    expect(results({ normalized_grade: 63 }, { rules: [local] })[0].level).toBe(
      L.MINIMAL,
    );
    expect(results({ attendance_pct: 55, normalized_grade: 95 })[0].level).toBe(
      L.HIGH,
    );
  });
  it('supports critical dimensions and renormalizes the remaining weights', () => {
    const weights = {
      ACADEMIC: 45,
      WELLBEING: 15,
      LIFE_PROJECT: 40,
      CONDONATION: 0,
    };
    const signals = { normalized_grade: 100, self_report: 3, plan_status: 3 };
    const policy = {
      ...initialPolicy,
      weights,
      mode: RiskAggregation.WEIGHTED,
    };
    expect(results(signals, { policy }).at(-1)).toMatchObject({
      level: L.LOW,
      score: 25,
    });
    expect(results(signals).at(-1)).toMatchObject({
      level: L.HIGH,
      score: 100,
    });
    expect(results({ plan_status: 3 }, { policy }).at(-1)?.level).toBe(
      L.NO_DATA,
    );
    expect(
      results(signals, {
        policy,
        rules: [
          {
            ...rule,
            dimension: D.OVERALL,
            indicator: 'score',
            operator: Op.GTE,
            value: 25,
          },
        ],
      }).at(-1)?.level,
    ).toBe(L.HIGH);
  });
  it('rejects invalid weights, unknown indicators and duplicate thresholds', () => {
    expect(riskPolicySchema.safeParse(initialPolicy).success).toBe(true);
    for (const invalid of [
      { weights: { ...initialPolicy.weights, ACADEMIC: 0 } },
      { rules: [rule, rule] },
      { rules: [{ ...rule, level: L.NO_DATA }] },
      { rules: [{ ...rule, dimension: D.WELLBEING }] },
    ]) {
      expect(
        riskPolicySchema.safeParse({ ...initialPolicy, ...invalid }).success,
      ).toBe(false);
    }
  });
  it.each([
    [95, RiskTrend.IMPROVING],
    [70, RiskTrend.STABLE],
    [50, RiskTrend.WORSENING],
  ] as const)(
    'compares severity against earlier assessments for %s',
    (grade, expected) => {
      const previous = results({ normalized_grade: 70 }).map((row) => ({
        ...row,
        id: 'id',
        periodId: 'past',
        beneficiaryId: 'student',
        calculatedAt: new Date(),
      }));
      const current = calculateRisk(
        {
          signals: { normalized_grade: grade },
          versionId: 'v',
          policy: initialPolicy,
          rules: [],
        },
        previous,
      );
      expect(current.at(-1)?.trend).toBe(expected);
      expect(current[1].trend).toBeNull();
    },
  );
  it('keeps a grade of 80 out of high and moderate with 0-100 global rules', () => {
    const bands = [
      [60, L.HIGH],
      [66, L.MODERATE],
      [90, L.LOW],
    ] as const;
    const rules = bands.map(([value, level]) => ({ ...rule, value, level }));
    expect(results({ normalized_grade: 80 }, { rules })[0].level).toBe(L.LOW);
  });
  it.each([
    [0, L.MINIMAL],
    [1, L.MODERATE],
    [2, L.HIGH],
  ] as const)('classifies %s rejected reports', (rejections, level) => {
    expect(results({ rejections })[3].level).toBe(level);
  });
  it.each([
    [1, L.LOW],
    [2, L.LOW],
    [3, L.MODERATE],
  ] as const)('classifies %s interviews', (interviews, level) => {
    expect(results({ interviews })[1].level).toBe(level);
  });
  it('raises the academic risk of a student who was not promoted', () => {
    expect(results({ not_promoted: 1 })[0].level).toBe(L.HIGH);
  });
});
