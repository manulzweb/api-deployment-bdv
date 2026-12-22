import { describe, it, expect } from 'vitest';
import { AcademicStatus } from '../../../common/enums/index.js';
import {
  collectSignals,
  criticalReasons,
  type Sources,
} from './collect-signals.js';
const empty: Sources = {
  academic: null,
  report: null,
  promotion: null,
  plans: [],
  interviews: 0,
  scale: null,
};
const academic: NonNullable<Sources['academic']> = {
  estimated: 3.75,
  final: null,
  normalized: null,
  attendance: 0,
  failed: 0,
  english: false,
  status: AcademicStatus.AT_RISK,
  subjects: ['PASSED', 'FAILED', 'CANCELLED', 'VALIDATED', 'IN_PROGRESS'],
  indicators: [],
};
describe('Risk input mapping', () => {
  it('uses estimated grades on the institution scale and preserves zero and false', () => {
    expect(
      collectSignals({ ...empty, academic, scale: { min: 0, max: 5 } }),
    ).toEqual({
      grade: 3.75,
      estimated_grade: 3.75,
      normalized_grade: 75,
      attendance_pct: 0,
      failed_subjects: 0,
      english_passed: 0,
      at_risk: 1,
      pass_rate: 50,
    });
  });
  it('prefers the stored final grade, including a failing grade of zero', () => {
    expect(
      collectSignals({
        ...empty,
        academic: {
          ...academic,
          final: 0,
          normalized: 0,
          status: AcademicStatus.FAILED,
        },
      }),
    ).toMatchObject({ grade: 0, normalized_grade: 0, failed: 1 });
  });
  it('extracts only numerical indicators and keeps life project separate from wellbeing', () => {
    const signals = collectSignals({
      ...empty,
      report: 'ON_ALERT',
      interviews: 2,
      academic: {
        ...academic,
        indicators: [
          {
            dimension: 'WELLBEING',
            indicator: 'EMOTIONAL_SOCIAL',
            value: 'MEDIUM',
          },
          { dimension: 'WELLBEING', indicator: 'PHYSICAL_HEALTH', value: '5' },
          { dimension: 'LIFE_PROJECT', indicator: 'ACTION_PLAN', value: 'LOW' },
          {
            dimension: 'LIFE_PROJECT',
            indicator: 'GOALS_MOTIVATION',
            value: 'invalid',
          },
        ],
      },
    });
    expect(signals).toMatchObject({
      wellbeing: 3,
      physical_health: 5,
      emotional_social: 3,
      life_project: 1,
      action_plan: 1,
      self_report: 3,
      interviews: 2,
    });
    expect(signals.goals_motivation).toBeUndefined();
  });
  it('does not penalize in-progress plans before review', () => {
    const plan = { committed: 20, completed: 15, approved: 1, rejections: 0 };
    expect(
      collectSignals({ ...empty, plans: [{ ...plan, status: 'IN_PROGRESS' }] }),
    ).toEqual({ plan_status: 0, rejections: 0 });
    expect(
      collectSignals({
        ...empty,
        plans: [
          { ...plan, status: 'REPORT_SUBMITTED' },
          { ...plan, status: 'REJECTED', rejections: 2 },
        ],
      }),
    ).toEqual({
      plan_status: 3,
      rejections: 2,
      approved_evidence: 1,
      hours_pct: 75,
    });
  });
  it('flags only a student who was not promoted', () => {
    expect(
      collectSignals({ ...empty, promotion: 'NOT_PROMOTED' }),
    ).toStrictEqual({ not_promoted: 1 });
    for (const promotion of ['PROMOTED', 'EXCEPTION_APPROVED'] as const)
      expect(collectSignals({ ...empty, promotion })).toStrictEqual({});
    expect(criticalReasons({ not_promoted: 1, self_report: 3 })).toEqual([
      'Self-report is ON_ALERT.',
      'Beneficiary was not promoted.',
    ]);
    expect(criticalReasons({ self_report: 2 })).toEqual([]);
  });
});
