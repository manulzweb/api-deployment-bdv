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
    expect(partial.academicStatus).toBe(AcademicStatus.PASSED);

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
    expect(m2.finalGrade).toBe(3.15);
    expect(m2.academicStatus).toBe(AcademicStatus.AT_RISK);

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
    expect(m3.academicStatus).toBe(AcademicStatus.PASSED);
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
    expect(lowAttendance.academicStatus).toBe(AcademicStatus.AT_RISK);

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
});
