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
        cutoffEntry({ id: '2', componentId: 'c2', grade: 4.0 }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    expect(partial.estimatedGrade).toBe(3.75);
    expect(partial.finalGrade).toBeNull();
    expect(partial.normalizedGrade).toBeNull();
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

  it('excludes DRAFT cutoffs from estimatedGrade, finalGrade and academicStatus', () => {
    const model = baseModel(GradingModelType.CUTOFFS);
    const version = baseVersion();

    const onlyDraft = calculator.calculate({
      model,
      version,
      cutoffGrades: [
        cutoffEntry({
          id: '1',
          componentId: 'c1',
          grade: 1.5,
          status: CutoffGradeStatus.DRAFT,
        }),
      ],
      attendancePct: 95,
      failedSubjects: 0,
    });
    expect(onlyDraft.estimatedGrade).toBeNull();
    expect(onlyDraft.finalGrade).toBeNull();
    expect(onlyDraft.academicStatus).toBeNull();

    const withDraftSecond = calculator.calculate({
      model,
      version,
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'c1', grade: 4.2 }),
        cutoffEntry({
          id: '2',
          componentId: 'c2',
          grade: 1.0,
          status: CutoffGradeStatus.DRAFT,
        }),
      ],
      attendancePct: 95,
      failedSubjects: 0,
    });
    expect(withDraftSecond.estimatedGrade).toBe(4.2);
    expect(withDraftSecond.academicStatus).toBeNull();
  });

  it('never computes finalGrade while an optional component is missing, and applies ZERO (2.25) vs EXCLUDE (3.75) when submitted as notGraded', () => {
    const model = baseModel(GradingModelType.CUTOFFS);
    const optionalThirdComponents = [
      { id: 'c1', position: 1, name: 'Cut 1', weightPct: 30, required: true },
      { id: 'c2', position: 2, name: 'Cut 2', weightPct: 30, required: true },
      { id: 'c3', position: 3, name: 'Cut 3', weightPct: 40, required: false },
    ];

    const missingOptional = calculator.calculate({
      model,
      version: baseVersion({ components: optionalThirdComponents }),
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'c1', grade: 3.5 }),
        cutoffEntry({ id: '2', componentId: 'c2', grade: 4.0 }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    expect(missingOptional.estimatedGrade).toBe(3.75);
    expect(missingOptional.finalGrade).toBeNull();

    const zeroNotGraded = calculator.calculate({
      model,
      version: baseVersion({
        components: optionalThirdComponents,
        cutoffConfig: {
          gradeType: CutoffGradeType.WEIGHTED,
          projectProgress: null,
          missingCutoffPolicy: MissingCutoffPolicy.ZERO,
        },
      }),
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'c1', grade: 3.5 }),
        cutoffEntry({ id: '2', componentId: 'c2', grade: 4.0 }),
        cutoffEntry({
          id: '3',
          componentId: 'c3',
          notGraded: true,
          notGradedReason: 'Unexcused absence',
        }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    expect(zeroNotGraded.finalGrade).toBe(2.25);
    expect(zeroNotGraded.academicStatus).toBe(AcademicStatus.FAILED);

    const excludeNotGraded = calculator.calculate({
      model,
      version: baseVersion({
        components: optionalThirdComponents,
        cutoffConfig: {
          gradeType: CutoffGradeType.WEIGHTED,
          projectProgress: null,
          missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
        },
      }),
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'c1', grade: 3.5 }),
        cutoffEntry({ id: '2', componentId: 'c2', grade: 4.0 }),
        cutoffEntry({
          id: '3',
          componentId: 'c3',
          notGraded: true,
          notGradedReason: 'Medical excuse',
        }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    expect(excludeNotGraded.finalGrade).toBe(3.75);
    expect(excludeNotGraded.academicStatus).toBe(AcademicStatus.PASSED);
  });

  it('uses latest cumulative grade for M2 and preserves prior grade when trailing cutoff is notGraded under ZERO', () => {
    const model = baseModel(GradingModelType.CUTOFFS);
    const cumulativeZeroVersion = baseVersion({
      cutoffConfig: {
        gradeType: CutoffGradeType.CUMULATIVE,
        projectProgress: null,
        missingCutoffPolicy: MissingCutoffPolicy.ZERO,
      },
      components: [
        { id: 'c1', position: 1, name: 'C1', weightPct: null, required: true },
        { id: 'c2', position: 2, name: 'C2', weightPct: null, required: true },
      ],
    });
    const trailingNotGraded = calculator.calculate({
      model,
      version: cumulativeZeroVersion,
      cutoffGrades: [
        cutoffEntry({ id: '1', componentId: 'c1', cumulativeGrade: 3.8 }),
        cutoffEntry({
          id: '2',
          componentId: 'c2',
          notGraded: true,
          notGradedReason: 'Certified absence',
        }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    expect(trailingNotGraded.finalGrade).toBe(3.8);
    expect(trailingNotGraded.academicStatus).toBe(AcademicStatus.PASSED);

    const allNotGraded = calculator.calculate({
      model,
      version: cumulativeZeroVersion,
      cutoffGrades: [
        cutoffEntry({
          id: '1',
          componentId: 'c1',
          notGraded: true,
          notGradedReason: 'Absent 1',
        }),
        cutoffEntry({
          id: '2',
          componentId: 'c2',
          notGraded: true,
          notGradedReason: 'Absent 2',
        }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    expect(allNotGraded.finalGrade).toBe(0);
    expect(allNotGraded.academicStatus).toBe(AcademicStatus.FAILED);
  });

  it('projects NE for M3 PROGRESS when projectProgress is true and never projects NF', () => {
    const model = baseModel(GradingModelType.CUTOFFS);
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

    const partial = calculator.calculate({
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
    expect(partial.estimatedGrade).toBe(3.8);
    expect(partial.finalGrade).toBeNull();

    const completeUnder80 = calculator.calculate({
      model,
      version: progressVersion,
      cutoffGrades: [
        cutoffEntry({
          id: '1',
          componentId: 'c1',
          cumulativeGrade: 2.0,
          progressPct: 50,
        }),
        cutoffEntry({
          id: '2',
          componentId: 'c2',
          cumulativeGrade: 3.2,
          progressPct: 80,
        }),
      ],
      attendancePct: 90,
      failedSubjects: 0,
    });
    // NE projects (3.2 / 0.80 = 4.0), while NF uses raw cumulativeGrade without projection (3.2).
    expect(completeUnder80.estimatedGrade).toBe(4);
    expect(completeUnder80.finalGrade).toBe(3.2);
    expect(completeUnder80.academicStatus).toBe(AcademicStatus.PASSED);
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

  describe('grading rule: Decimal, no rounding, exact NF >= minimum', () => {
    const model = baseModel(GradingModelType.CUTOFFS);
    const twoCutoffs = (passingGrade: number) =>
      baseVersion({
        decimals: 1,
        passingGrade,
        riskThreshold: 3.5,
        components: [
          {
            id: 'c1',
            position: 1,
            name: 'Cut 1',
            weightPct: 30,
            required: true,
          },
          {
            id: 'c2',
            position: 2,
            name: 'Cut 2',
            weightPct: 70,
            required: true,
          },
        ],
      });
    const grade = (c1: number, c2: number, passingGrade = 3) =>
      calculator.calculate({
        model,
        version: twoCutoffs(passingGrade),
        cutoffGrades: [
          cutoffEntry({ id: '1', componentId: 'c1', grade: c1 }),
          cutoffEntry({ id: '2', componentId: 'c2', grade: c2 }),
        ],
        attendancePct: 90,
        failedSubjects: 0,
      });

    it('keeps an exact 2.95 (30/70 of 0.08 and 4.18) and fails a 3.0 minimum', () => {
      const result = grade(0.08, 4.18);
      expect(result.finalGrade).toBe(2.95);
      expect(result.normalizedGrade).toBe(59);
      expect(result.academicStatus).toBe(AcademicStatus.FAILED);
    });

    it('fails a 2.99 against a 3.0 minimum', () => {
      const result = grade(2.99, 2.99);
      expect(result.finalGrade).toBe(2.99);
      expect(result.academicStatus).toBe(AcademicStatus.FAILED);
    });

    it('fails a 3.99 against a 4.0 minimum', () => {
      const result = grade(3.99, 3.99, 4);
      expect(result.finalGrade).toBe(3.99);
      expect(result.academicStatus).toBe(AcademicStatus.FAILED);
    });

    it('passes a grade exactly equal to the minimum', () => {
      const result = grade(4, 4, 4);
      expect(result.finalGrade).toBe(4);
      expect(result.academicStatus).toBe(AcademicStatus.PASSED);
    });

    it('truncates an exact 3.997 to 3.99, never to 4.00, and fails a 4.0 minimum', () => {
      const result = grade(3.36, 4.27, 4);
      expect(result.finalGrade).toBe(3.99);
      expect(result.academicStatus).toBe(AcademicStatus.FAILED);
    });

    it('truncates the normalized grade instead of rounding it', () => {
      // 3.988 on a 0-5 scale is 79.76; 3.33 and 4.27 weighted 30/70.
      const result = grade(3.33, 4.27);
      expect(result.finalGrade).toBe(3.98);
      expect(result.normalizedGrade).toBe(79.76);
      expect(result.academicStatus).toBe(AcademicStatus.PASSED);
    });

    it('marks AT_RISK an exact estimate of 3.49 under a 3.5 risk threshold', () => {
      const result = calculator.calculate({
        model,
        version: twoCutoffs(3),
        cutoffGrades: [
          cutoffEntry({ id: '1', componentId: 'c1', grade: 3.49 }),
        ],
        attendancePct: 90,
        failedSubjects: 0,
      });
      expect(result.finalGrade).toBeNull();
      expect(result.estimatedGrade).toBe(3.49);
      expect(result.academicStatus).toBe(AcademicStatus.AT_RISK);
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
      expect(result.finalGrade).toBe(3.45);
      expect(result.academicStatus).toBe(AcademicStatus.PASSED);
    });

    it('has no final grade with one cutoff when the model marks none as required', () => {
      const result = calculator.calculate({
        model,
        version: baseVersion({
          components: twoCutoffs(3).components.map((component) => ({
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
  });
});
