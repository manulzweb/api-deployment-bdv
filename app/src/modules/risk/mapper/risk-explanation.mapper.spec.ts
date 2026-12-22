import { describe, expect, it } from 'vitest';
import { RiskDimension, RiskLevel, Role } from '../../../common/enums/index.js';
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
    const explanation = RiskExplanationMapper.toResponse(rows, {
      role: Role.ADMIN,
    });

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

  it('keeps the indicators of every dimension for the admin and the operator', () => {
    for (const role of [Role.ADMIN, Role.IES_OPERATOR]) {
      const { dimensions } = RiskExplanationMapper.toResponse(rows, { role });
      expect(dimensions.map((row) => row.dimension)).toEqual([
        RiskDimension.ACADEMIC,
        RiskDimension.CONDONATION,
        RiskDimension.LIFE_PROJECT,
        RiskDimension.WELLBEING,
      ]);
      expect(dimensions.every((row) => Array.isArray(row.indicators))).toBe(
        true,
      );
    }
  });

  it('gives the supervisor levels and scores but no wellbeing or life project indicators', () => {
    const full = RiskExplanationMapper.toResponse(rows, { role: Role.ADMIN });
    const { dimensions, overall } = RiskExplanationMapper.toResponse(rows, {
      role: Role.SUPERVISOR,
    });

    expect(overall).toEqual(full.overall);
    expect(dimensions).toHaveLength(4);
    for (const row of dimensions) {
      const original = full.dimensions.find(
        ({ dimension }) => dimension === row.dimension,
      );
      expect(row.level).toBe(original?.level);
      expect(row.score).toBe(original?.score);
      const restricted =
        row.dimension === RiskDimension.WELLBEING ||
        row.dimension === RiskDimension.LIFE_PROJECT;
      expect('indicators' in row).toBe(!restricted);
    }
  });
});
