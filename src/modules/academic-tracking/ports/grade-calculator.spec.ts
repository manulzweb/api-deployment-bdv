import { describe, expect, it } from 'vitest';
import {
  AcademicStatus,
  AverageType,
  CutoffGradeStatus,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  GradingModelVersionStatus,
  MissingCutoffPolicy,
  Periodicity,
  SingleGradeMode,
} from '../../../common/enums/index.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import type { CutoffGrade } from '../academic-tracking.types.js';
import { PureGradeCalculator } from './grade-calculator.js';

const now = new Date('2026-08-01T12:00:00Z');

function baseModel(modelType: GradingModelType): GradingModel {
  return {
    id: 'model-1',
    code: 'TEST_MODEL',
    name: 'Test Model',
    modelType,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}

function baseVersion(
  overrides: Partial<GradingModelVersion> = {},
): GradingModelVersion {
  return {
    id: 'ver-1',
    gradingModelId: 'model-1',
    version: 1,
    sourceVersionId: null,
    status: GradingModelVersionStatus.PUBLISHED,
    publishedById: 'admin-1',
    publishedAt: now,
    scaleMin: 0,
    scaleMax: 5,
    decimals: 2,
    passingGrade: 3,
    riskThreshold: 3.3,
    periodicity: Periodicity.SEMIANNUAL,
    tracksAttendance: true,
    minAttendancePct: 80,
    englishMode: EnglishMode.NOT_APPLICABLE,
    englishPassingGrade: null,
    tracksMerits: false,
    tracksFailedSubjects: true,
    maxFailedSubjects: 1,
    cutoffConfig: {
      gradeType: CutoffGradeType.WEIGHTED,
      projectProgress: null,
      missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
    },
    singleGradeConfig: null,
    components: [
      { id: 'c1', position: 1, name: 'Cut 1', weightPct: 30, required: true },
      { id: 'c2', position: 2, name: 'Cut 2', weightPct: 30, required: true },
      { id: 'c3', position: 3, name: 'Cut 3', weightPct: 40, required: true },
    ],
    promotionRules: [],
    riskRules: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function cutoffEntry(overrides: Partial<CutoffGrade>): CutoffGrade {
  return {
    id: 'cg-1',
    trackingRecordId: 'tr-1',
    componentId: 'c1',
    grade: null,
    cumulativeGrade: null,
    progressPct: null,
    gradedOn: '2026-09-01',
    notGraded: false,
    notGradedReason: null,
    notes: null,
    status: CutoffGradeStatus.SUBMITTED,
    correctionReason: null,
    registeredById: 'op-1',
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('PureGradeCalculator', () => {
  const calculator = new PureGradeCalculator();

  it('computes partial estimated grade and final weighted grade for M1', () => {
    const model = baseModel(GradingModelType.CUTOFFS);
    const version = baseVersion();

    const partial = calculator.calculate({
      model,
      version,
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'c1', grade: 3.5 }),
        cutoffEntry({
          id: '2',
          componentId: 'c2',
          grade: 4.0,
          status: CutoffGradeStatus.DRAFT,
        }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    expect(partial.estimatedGrade).toBe(3.75);
    expect(partial.finalGrade).toBeNull();
    expect(partial.normalizedGrade).toBeNull();
    // No final grade and the estimate is above the threshold: "En curso".
    expect(partial.academicStatus).toBeNull();

    const complete = calculator.calculate({
      model,
      version,
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'c1', grade: 3.5 }),
        cutoffEntry({ id: '2', componentId: 'c2', grade: 4.0 }),
        cutoffEntry({ id: '3', componentId: 'c3', grade: 3.0 }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    expect(complete.estimatedGrade).toBe(3.45);
    expect(complete.finalGrade).toBe(3.45);
    expect(complete.normalizedGrade).toBe(69);
    expect(complete.academicStatus).toBe(AcademicStatus.PASSED);
  });

  it('applies MissingCutoffPolicy.ZERO vs EXCLUDE on notGraded cutoffs', () => {
    const model = baseModel(GradingModelType.CUTOFFS);
    const zeroVersion = baseVersion({
      cutoffConfig: {
        gradeType: CutoffGradeType.WEIGHTED,
        projectProgress: null,
        missingCutoffPolicy: MissingCutoffPolicy.ZERO,
      },
    });

    const result = calculator.calculate({
      model,
      version: zeroVersion,
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'c1', grade: 4.0 }),
        cutoffEntry({
          id: '2',
          componentId: 'c2',
          notGraded: true,
          notGradedReason: 'Medical leave',
        }),
        cutoffEntry({ id: '3', componentId: 'c3', grade: 4.0 }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    // (4.0 * 30 + 0 * 30 + 4.0 * 40) / 100 = 2.80 -> FAILED (< 3.0)
    expect(result.finalGrade).toBe(2.8);
    expect(result.academicStatus).toBe(AcademicStatus.FAILED);
  });

  it('uses latest cumulative grade for M2 and projects progress for M3', () => {
    const model = baseModel(GradingModelType.CUTOFFS);
    const cumulativeVersion = baseVersion({
      cutoffConfig: {
        gradeType: CutoffGradeType.CUMULATIVE,
        projectProgress: null,
        missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
      },
      components: [
        { id: 'c1', position: 1, name: 'C1', weightPct: null, required: true },
        { id: 'c2', position: 2, name: 'C2', weightPct: null, required: true },
      ],
    });
    const m2 = calculator.calculate({
      model,
      version: cumulativeVersion,
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'c1', cumulativeGrade: 2.9 }),
        cutoffEntry({ id: '2', componentId: 'c2', cumulativeGrade: 3.15 }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    // 3.15 is below the risk threshold (3.3) but the final grade passes.
    expect(m2.finalGrade).toBe(3.15);
    expect(m2.academicStatus).toBe(AcademicStatus.PASSED);

    const progressVersion = baseVersion({
      cutoffConfig: {
        gradeType: CutoffGradeType.PROGRESS,
        projectProgress: true,
        missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
      },
      components: [
        { id: 'c1', position: 1, name: 'C1', weightPct: null, required: true },
        { id: 'c2', position: 2, name: 'C2', weightPct: null, required: true },
      ],
    });
    const m3 = calculator.calculate({
      model,
      version: progressVersion,
      cutoffGrades: [
        cutoffEntry({
          id: '1',
          componentId: 'c1',
          cumulativeGrade: 2.28,
          progressPct: 60,
        }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    expect(m3.estimatedGrade).toBe(3.8);
    expect(m3.finalGrade).toBeNull();
    expect(m3.academicStatus).toBeNull();
  });

  it('calculates DIRECT and AVERAGE single-grade models and flags attendance/failedSubjects', () => {
    const model = baseModel(GradingModelType.SINGLE_GRADE);
    const avgVersion = baseVersion({
      scaleMin: 0,
      scaleMax: 100,
      decimals: 1,
      passingGrade: 60,
      riskThreshold: 70,
      cutoffConfig: null,
      singleGradeConfig: {
        mode: SingleGradeMode.AVERAGE,
        averageType: AverageType.SIMPLE,
      },
      components: [
        { id: 'g1', position: 1, name: 'G1', weightPct: null, required: true },
        { id: 'g2', position: 2, name: 'G2', weightPct: null, required: true },
      ],
    });

    const lowAttendance = calculator.calculate({
      model,
      version: avgVersion,
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'g1', grade: 80 }),
        cutoffEntry({ id: '2', componentId: 'g2', grade: 90 }),
      ],
      attendancePct: 75,
      failedSubjects: 0,
    });
    // With a final grade, low attendance does not hide the pass (section 4.4).
    expect(lowAttendance.finalGrade).toBe(85);
    expect(lowAttendance.normalizedGrade).toBe(85);
    expect(lowAttendance.academicStatus).toBe(AcademicStatus.PASSED);

    const tooManyFailed = calculator.calculate({
      model,
      version: avgVersion,
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'g1', grade: 80 }),
        cutoffEntry({ id: '2', componentId: 'g2', grade: 90 }),
      ],
      attendancePct: 95,
      failedSubjects: 2,
    });
    expect(tooManyFailed.academicStatus).toBe(AcademicStatus.FAILED);
  });
  describe('grading rule: Decimal, rounded half up to 1 decimal, NF >= minimum', () => {
    const model = baseModel(GradingModelType.CUTOFFS);
    const twoCutoffs = baseVersion({
      decimals: 1,
      passingGrade: 3,
      riskThreshold: 3.5,
      components: [
        { id: 'c1', position: 1, name: 'Cut 1', weightPct: 30, required: true },
        { id: 'c2', position: 2, name: 'Cut 2', weightPct: 70, required: true },
      ],
    });
    const grade = (c1: number, c2: number) =>
      calculator.calculate({
        model,
        version: twoCutoffs,
        cutoffGrades: [
          cutoffEntry({ id: '1', componentId: 'c1', grade: c1 }),
          cutoffEntry({ id: '2', componentId: 'c2', grade: c2 }),
        ],
        attendancePct: 90,
        failedSubjects: 0,
      });

    it('rounds an exact 2.95 (30/70 of 0.08 and 4.18) up to 3.0 and passes', () => {
      // 0.08 x 30 + 4.18 x 70 = 295.0 / 100 = 2.95 exactly; floats give 2.9499...
      const result = grade(0.08, 4.18);
      expect(result.finalGrade).toBe(3);
      expect(result.normalizedGrade).toBe(60);
      expect(result.academicStatus).toBe(AcademicStatus.PASSED);
    });

    it('rounds a 2.94 down to 2.9 and fails', () => {
      // 2.94 x 30 + 2.94 x 70 = 294 / 100 = 2.94 exactly.
      const result = grade(2.94, 2.94);
      expect(result.finalGrade).toBe(2.9);
      expect(result.normalizedGrade).toBe(58);
      expect(result.academicStatus).toBe(AcademicStatus.FAILED);
    });

    it('rounds a 2.99 up to 3.0 and passes', () => {
      const result = grade(2.99, 2.99);
      expect(result.finalGrade).toBe(3);
      expect(result.academicStatus).toBe(AcademicStatus.PASSED);
    });

    it('passes an exact 3.0 and the threshold does not turn it into AT_RISK', () => {
      // 2.3 x 30 + 3.3 x 70 = 69 + 231 = 300 / 100 = 3.0 exactly.
      const result = grade(2.3, 3.3);
      expect(result.finalGrade).toBe(3);
      expect(result.normalizedGrade).toBe(60);
      expect(result.academicStatus).toBe(AcademicStatus.PASSED);
    });

    it('passes the 3.45 of the design example even with a 3.5 risk threshold', () => {
      const result = calculator.calculate({
        model,
        version: baseVersion({ decimals: 1, riskThreshold: 3.5 }),
        cutoffGrades: [
          cutoffEntry({ id: '1', componentId: 'c1', grade: 3.5 }),
          cutoffEntry({ id: '2', componentId: 'c2', grade: 4.0 }),
          cutoffEntry({ id: '3', componentId: 'c3', grade: 3.0 }),
        ],
        attendancePct: 90,
        failedSubjects: 0,
      });
      // 3.45 rounds half up to 3.5 with 1 decimal.
      expect(result.finalGrade).toBe(3.5);
      expect(result.academicStatus).toBe(AcademicStatus.PASSED);
    });

    it('has no final grade while a cutoff is missing, only an estimate', () => {
      const result = calculator.calculate({
        model,
        version: twoCutoffs,
        cutoffGrades: [cutoffEntry({ id: '1', componentId: 'c1', grade: 4.0 })],
        attendancePct: 90,
        failedSubjects: 0,
      });
      expect(result.estimatedGrade).toBe(4);
      expect(result.finalGrade).toBeNull();
      expect(result.normalizedGrade).toBeNull();
      expect(result.academicStatus).toBeNull();
    });

    it('has no final grade with one cutoff when the model marks none as required', () => {
      const result = calculator.calculate({
        model,
        version: baseVersion({
          components: twoCutoffs.components.map((component) => ({
            ...component,
            required: false,
          })),
        }),
        cutoffGrades: [cutoffEntry({ id: '1', componentId: 'c1', grade: 2.0 })],
        attendancePct: 90,
        failedSubjects: 0,
      });
      expect(result.finalGrade).toBeNull();
      expect(result.estimatedGrade).toBe(2);
      expect(result.academicStatus).toBe(AcademicStatus.AT_RISK);
    });

    it('fails a passing grade with too many failed subjects', () => {
      const result = calculator.calculate({
        model,
        version: twoCutoffs,
        cutoffGrades: [
          cutoffEntry({ id: '1', componentId: 'c1', grade: 4.0 }),
          cutoffEntry({ id: '2', componentId: 'c2', grade: 4.0 }),
        ],
        attendancePct: 90,
        failedSubjects: 2,
      });
      expect(result.finalGrade).toBe(4);
      expect(result.academicStatus).toBe(AcademicStatus.FAILED);
    });
  });
});
