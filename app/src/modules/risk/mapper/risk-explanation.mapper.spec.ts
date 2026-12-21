import { describe, expect, it } from 'vitest';
import { RiskDimension, RiskLevel } from '../../../common/enums/index.js';
import { calculateRisk } from '../rules/calculate-risk.js';
import { initialPolicy } from '../rules/risk-defaults.js';
import { RiskExplanationMapper } from './risk-explanation.mapper.js';

const calculatedAt = new Date('2027-03-01T12:00:00.000Z');
const rows = calculateRisk(
  {
    signals: { normalized_grade: 70, not_promoted: 1, attendance_pct: 95 },
    versionId: null,
    policy: initialPolicy,
    rules: [],
  },
  [],
).map((row) => ({
  ...row,
  id: row.dimension,
  beneficiaryId: 'student',
  periodId: 'p1',
  calculatedAt,
}));

describe('RiskExplanationMapper', () => {
  it('explains each indicator, the contributions and the critical reasons', () => {
    const explanation = RiskExplanationMapper.toResponse(rows);

    expect(explanation.overall).toEqual({
      level: RiskLevel.HIGH,
      score: 100,
      mode: 'WORST',
      contributions: [
        {
          dimension: RiskDimension.ACADEMIC,
          level: RiskLevel.HIGH,
          weight: 25,
        },
      ],
      criticalReasons: ['Beneficiary was not promoted.'],
    });
    expect(explanation.calculatedAt).toBe(calculatedAt.toISOString());
    expect(explanation.dimensions).toHaveLength(4);
    expect(explanation.dimensions[0]?.indicators).toEqual([
      {
        indicator: 'normalized_grade',
        actual: 70,
        level: RiskLevel.MODERATE,
        rule: { operator: '<', value: 76, level: RiskLevel.MODERATE },
      },
      {
        indicator: 'attendance_pct',
        actual: 95,
        level: RiskLevel.MINIMAL,
        rule: null,
      },
      {
        indicator: 'not_promoted',
        actual: 1,
        level: RiskLevel.HIGH,
        rule: { operator: '=', value: 1, level: RiskLevel.HIGH },
      },
    ]);
  });
});
