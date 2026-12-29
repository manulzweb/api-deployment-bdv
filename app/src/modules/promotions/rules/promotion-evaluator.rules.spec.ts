import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  AcademicStatus,
  PeriodStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  RuleOperator,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { PromotionRule } from '../../grading-models/grading-models.types.js';
import type {
  PromotionEvaluation,
  PromotionException,
} from '../promotions.types.js';
import {
  assertCanManuallyAdjust,
  assertCanRequestException,
  assertCanReviewException,
  assertPeriodClosedForPromotion,
  compareDecimalRule,
  evaluatePromotionRules,
  evaluationIsOutdated,
  normalizePromotionIndicator,
  resolvePromotionOutcome,
  type PromotionRuleMetrics,
} from './promotion-evaluator.rules.js';

function closedMetrics(
  overrides: Partial<PromotionRuleMetrics> = {},
): PromotionRuleMetrics {
  return {
    trackingStatus: TrackingRecordStatus.CLOSED,
    finalGrade: 4.0,
    normalizedGrade: 80,
    academicStatus: AcademicStatus.PASSED,
    failedSubjects: 0,
    attendancePct: 92,
    englishPassed: true,
    selfReportSubmitted: true,
    ...overrides,
  };
}

function makeEvaluation(
  overrides: Partial<PromotionEvaluation> = {},
): PromotionEvaluation {
  const now = new Date('2026-06-20T12:00:00Z');
  return {
    id: 'eval-1',
    iesId: 'ies-1',
    beneficiaryId: 'ben-1',
    periodId: 'period-1',
    trackingRecordId: 'track-1',
    currentSemester: 3,
    programDurationSemesters: 8,
    computedClassification: PromotionClassification.ELIGIBLE,
    effectiveClassification: PromotionClassification.ELIGIBLE,
    evaluatedRules: [],
    manualAdjustmentReason: null,
    adjustedById: null,
    adjustedAt: null,
    evaluatedAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeException(
  overrides: Partial<PromotionException> = {},
): PromotionException {
  const now = new Date('2026-06-20T14:00:00Z');
  return {
    id: 'exc-1',
    iesId: 'ies-1',
    evaluationId: 'eval-1',
    beneficiaryId: 'ben-1',
    periodId: 'period-1',
    reason: 'Hospitalization during finals with recovery commitment.',
    status: PromotionExceptionStatus.PENDING,
    requestedById: 'user-op',
    requestedAt: now,
    reviewedById: null,
    reviewedAt: null,
    reviewComment: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('promotion-evaluator.rules', () => {
  describe('normalizePromotionIndicator & compareDecimalRule', () => {
    it('normalizes both camelCase and legacy snake_case indicators', () => {
      expect(normalizePromotionIndicator('final_grade')).toBe('finalGrade');
      expect(normalizePromotionIndicator('finalGrade')).toBe('finalGrade');
      expect(normalizePromotionIndicator('failed_subjects')).toBe(
        'failedSubjects',
      );
      expect(normalizePromotionIndicator('attendance_pct')).toBe(
        'attendancePct',
      );
      expect(normalizePromotionIndicator('english_passed')).toBe(
        'englishPassed',
      );
      expect(normalizePromotionIndicator('self_report_submitted')).toBe(
        'selfReportSubmitted',
      );
      expect(normalizePromotionIndicator('unknown_metric')).toBeNull();
    });

    it('compares decimal boundaries exactly without floating-point drift', () => {
      expect(compareDecimalRule(2.999, RuleOperator.GTE, 3)).toBe(false);
      expect(compareDecimalRule(3.0, RuleOperator.GTE, 3)).toBe(true);
      expect(compareDecimalRule(true, RuleOperator.EQ, 1)).toBe(true);
      expect(compareDecimalRule(false, RuleOperator.EQ, 1)).toBe(false);
      expect(compareDecimalRule(null, RuleOperator.GTE, 3)).toBe(false);
    });
  });

  describe('evaluatePromotionRules', () => {
    it('marks non-closed tracking records as NOT_ELIGIBLE regardless of metrics', () => {
      const result = evaluatePromotionRules({
        metrics: closedMetrics({
          trackingStatus: TrackingRecordStatus.CLOSURE_REQUESTED,
        }),
        modelRules: [
          {
            id: 'r1',
            indicator: 'finalGrade',
            operator: RuleOperator.GTE,
            value: 3,
            blocking: true,
          },
        ],
        globalRules: [],
      });

      expect(result.computedClassification).toBe(
        PromotionClassification.NOT_ELIGIBLE,
      );
      expect(result.evaluatedRules[0]?.source).toBe('TRACKING_CLOSURE');
      expect(result.evaluatedRules[0]?.passed).toBe(false);
    });

    it('gives grading model rules precedence over global promotion rules', () => {
      const modelRules: PromotionRule[] = [
        {
          id: 'model-r1',
          indicator: 'finalGrade',
          operator: RuleOperator.GTE,
          value: 3.5,
          blocking: true,
        },
      ];
      const globalRules: PromotionRule[] = [
        {
          id: 'global-r1',
          indicator: 'final_grade',
          operator: RuleOperator.GTE,
          value: 3,
          blocking: true,
        },
      ];

      const result = evaluatePromotionRules({
        metrics: closedMetrics({ finalGrade: 3.2 }),
        modelRules,
        globalRules,
      });

      expect(result.computedClassification).toBe(
        PromotionClassification.NOT_ELIGIBLE,
      );
      expect(result.evaluatedRules).toHaveLength(1);
      expect(result.evaluatedRules[0]?.source).toBe('MODEL');
      expect(result.evaluatedRules[0]?.ruleId).toBe('model-r1');
    });

    it('uses global snake_case rules when model has no promotion rules', () => {
      const globalRules: PromotionRule[] = [
        {
          id: 'g1',
          indicator: 'final_grade',
          operator: RuleOperator.GTE,
          value: 3,
          blocking: true,
        },
        {
          id: 'g2',
          indicator: 'failed_subjects',
          operator: RuleOperator.LTE,
          value: 2,
          blocking: true,
        },
      ];

      const eligible = evaluatePromotionRules({
        metrics: closedMetrics({ finalGrade: 3.4, failedSubjects: 1 }),
        modelRules: [],
        globalRules,
      });
      expect(eligible.computedClassification).toBe(
        PromotionClassification.ELIGIBLE,
      );
      expect(
        eligible.evaluatedRules.every((item) => item.source === 'GLOBAL'),
      ).toBe(true);

      const failedSubjects = evaluatePromotionRules({
        metrics: closedMetrics({ finalGrade: 3.8, failedSubjects: 3 }),
        modelRules: [],
        globalRules,
      });
      expect(failedSubjects.computedClassification).toBe(
        PromotionClassification.NOT_ELIGIBLE,
      );
    });

    it('classifies informative failure or AT_RISK status as REQUIRES_DECISION', () => {
      const modelRules: PromotionRule[] = [
        {
          id: 'm1',
          indicator: 'finalGrade',
          operator: RuleOperator.GTE,
          value: 3,
          blocking: true,
        },
        {
          id: 'm2',
          indicator: 'attendancePct',
          operator: RuleOperator.GTE,
          value: 80,
          blocking: false,
        },
      ];

      const informativeFail = evaluatePromotionRules({
        metrics: closedMetrics({ finalGrade: 3.5, attendancePct: 72 }),
        modelRules,
        globalRules: [],
      });
      expect(informativeFail.computedClassification).toBe(
        PromotionClassification.REQUIRES_DECISION,
      );

      const atRiskStudent = evaluatePromotionRules({
        metrics: closedMetrics({
          academicStatus: AcademicStatus.AT_RISK,
          finalGrade: 3.5,
          attendancePct: 95,
        }),
        modelRules,
        globalRules: [],
      });
      expect(atRiskStudent.computedClassification).toBe(
        PromotionClassification.REQUIRES_DECISION,
      );
    });

    it.each(['modelRules', 'globalRules'] as const)(
      'never lets a FAILED student be ELIGIBLE, even when every rule of %s passes',
      (source) => {
        const rule: PromotionRule = {
          id: 'r1',
          indicator: 'attendancePct',
          operator: RuleOperator.GTE,
          value: 80,
          blocking: true,
        };

        const result = evaluatePromotionRules({
          metrics: closedMetrics({ academicStatus: AcademicStatus.FAILED }),
          modelRules: [],
          globalRules: [],
          [source]: [rule],
        });

        expect(result.computedClassification).toBe(
          PromotionClassification.NOT_ELIGIBLE,
        );
        expect(result.evaluatedRules).toMatchObject([
          { ruleId: 'r1', passed: true },
          {
            indicator: 'academicStatus',
            passed: false,
            blocking: true,
            message: 'Academic status is FAILED.',
          },
        ]);
      },
    );

    it('falls back to tracking academicStatus when no model or global rules exist', () => {
      expect(
        evaluatePromotionRules({
          metrics: closedMetrics({ academicStatus: AcademicStatus.PASSED }),
          modelRules: [],
          globalRules: [],
        }).computedClassification,
      ).toBe(PromotionClassification.ELIGIBLE);

      expect(
        evaluatePromotionRules({
          metrics: closedMetrics({ academicStatus: AcademicStatus.AT_RISK }),
          modelRules: [],
          globalRules: [],
        }).computedClassification,
      ).toBe(PromotionClassification.REQUIRES_DECISION);

      expect(
        evaluatePromotionRules({
          metrics: closedMetrics({ academicStatus: AcademicStatus.FAILED }),
          modelRules: [],
          globalRules: [],
        }).computedClassification,
      ).toBe(PromotionClassification.NOT_ELIGIBLE);
    });
  });

  describe('workflow guards & resolvePromotionOutcome', () => {
    it('requires approval after a previous adjustment becomes stale', () => {
      expect(() =>
        resolvePromotionOutcome({
          evaluation: makeEvaluation({
            computedClassification: PromotionClassification.NOT_ELIGIBLE,
            effectiveClassification: PromotionClassification.ELIGIBLE,
          }),
          exception: null,
        }),
      ).toThrow(ConflictException);
    });
    it('enforces period closure before evaluating or promoting', () => {
      expect(() =>
        assertPeriodClosedForPromotion({
          periodCode: '2027-01',
          periodStatus: PeriodStatus.OPEN,
          iesClosed: false,
        }),
      ).toThrow(ConflictException);

      expect(() =>
        assertPeriodClosedForPromotion({
          periodCode: '2027-01',
          periodStatus: PeriodStatus.OPEN,
          iesClosed: true,
        }),
      ).not.toThrow();
    });

    it('rejects manual adjustments after promotion execution or without reason', () => {
      expect(() =>
        assertCanManuallyAdjust({ alreadyPromoted: true, reason: 'Valid' }),
      ).toThrow(ConflictException);
      expect(() =>
        assertCanManuallyAdjust({ alreadyPromoted: false, reason: '   ' }),
      ).toThrow(ConflictException);
    });

    it('enforces exception request & review rules', () => {
      expect(() =>
        assertCanRequestException({
          evaluation: makeEvaluation({
            effectiveClassification: PromotionClassification.ELIGIBLE,
          }),
          alreadyPromoted: false,
          existingException: null,
        }),
      ).toThrow(ConflictException);

      expect(() =>
        assertCanReviewException({
          exception: makeException(),
          alreadyPromoted: false,
          targetStatus: PromotionExceptionStatus.REJECTED,
          reviewComment: '   ',
        }),
      ).toThrow(ConflictException);
    });

    it('advances semester for ELIGIBLE and graduates at final semester', () => {
      const regular = resolvePromotionOutcome({
        evaluation: makeEvaluation({
          currentSemester: 3,
          programDurationSemesters: 8,
          effectiveClassification: PromotionClassification.ELIGIBLE,
        }),
        exception: null,
      });
      expect(regular).toEqual({
        result: PromotionResult.PROMOTED,
        previousSemester: 3,
        newSemester: 4,
        graduated: false,
        approvedById: null,
      });

      const graduating = resolvePromotionOutcome({
        evaluation: makeEvaluation({
          currentSemester: 8,
          programDurationSemesters: 8,
          effectiveClassification: PromotionClassification.ELIGIBLE,
        }),
        exception: null,
      });
      expect(graduating).toEqual({
        result: PromotionResult.PROMOTED,
        previousSemester: 8,
        newSemester: 8,
        graduated: true,
        approvedById: null,
      });
    });

    it('resolves EXCEPTION_APPROVED, NOT_PROMOTED, and REQUIRES_DECISION conflict cleanly', () => {
      const exceptionApproved = resolvePromotionOutcome({
        evaluation: makeEvaluation({
          currentSemester: 2,
          programDurationSemesters: 8,
          effectiveClassification: PromotionClassification.NOT_ELIGIBLE,
        }),
        exception: makeException({
          status: PromotionExceptionStatus.APPROVED,
          reviewedById: 'admin-1',
        }),
      });
      expect(exceptionApproved).toEqual({
        result: PromotionResult.EXCEPTION_APPROVED,
        previousSemester: 2,
        newSemester: 3,
        graduated: false,
        approvedById: 'admin-1',
      });

      const notPromoted = resolvePromotionOutcome({
        evaluation: makeEvaluation({
          currentSemester: 2,
          programDurationSemesters: 8,
          effectiveClassification: PromotionClassification.NOT_ELIGIBLE,
        }),
        exception: null,
      });
      expect(notPromoted).toEqual({
        result: PromotionResult.NOT_PROMOTED,
        previousSemester: 2,
        newSemester: 2,
        graduated: false,
        approvedById: null,
      });

      expect(() =>
        resolvePromotionOutcome({
          evaluation: makeEvaluation({
            effectiveClassification: PromotionClassification.REQUIRES_DECISION,
          }),
          exception: null,
        }),
      ).toThrow(ConflictException);
    });
  });
});

describe('evaluationIsOutdated', () => {
  const rule = (indicator: string, value: number): PromotionRule => ({
    id: indicator,
    indicator,
    operator: RuleOperator.GTE,
    value,
    blocking: true,
  });
  const evaluated = (
    metrics: PromotionRuleMetrics,
    rules: { modelRules?: PromotionRule[]; globalRules?: PromotionRule[] } = {},
  ) =>
    makeEvaluation(
      evaluatePromotionRules({
        metrics,
        modelRules: [],
        globalRules: [],
        ...rules,
      }),
    );

  it.each([
    ['model', { modelRules: [rule('final_grade', 3)] }],
    ['global', { globalRules: [rule('finalGrade', 3)] }],
  ])('notices a new value of a %s rule even if it still passes', (_, rules) => {
    const evaluation = evaluated(closedMetrics(), rules);

    expect(evaluationIsOutdated(evaluation, closedMetrics())).toBe(false);
    expect(
      evaluationIsOutdated(evaluation, closedMetrics({ finalGrade: 3.9 })),
    ).toBe(true);
    // No rule looks at it.
    expect(
      evaluationIsOutdated(evaluation, closedMetrics({ attendancePct: 80 })),
    ).toBe(false);
  });

  it('notices the academic status without a rule about it', () => {
    const rules = { modelRules: [rule('finalGrade', 3)] };
    const failed = closedMetrics({ academicStatus: AcademicStatus.FAILED });

    expect(evaluationIsOutdated(evaluated(failed, rules), failed)).toBe(false);
    expect(
      evaluationIsOutdated(evaluated(failed, rules), closedMetrics()),
    ).toBe(true);
    expect(
      evaluationIsOutdated(evaluated(closedMetrics(), rules), failed),
    ).toBe(true);
  });

  it('notices a sheet reopened or closed since', () => {
    const open = closedMetrics({ trackingStatus: TrackingRecordStatus.OPEN });

    expect(evaluationIsOutdated(evaluated(closedMetrics()), open)).toBe(true);
    expect(evaluationIsOutdated(evaluated(open), closedMetrics())).toBe(true);
    expect(evaluationIsOutdated(evaluated(open), open)).toBe(false);
  });
});
