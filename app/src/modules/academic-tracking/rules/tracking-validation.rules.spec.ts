import { BadRequestException, ConflictException } from '@nestjs/common';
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
  PeriodStatus,
  Periodicity,
  SingleGradeMode,
  TrackingRecordStatus,
  TrackingWarningCode,
} from '../../../common/enums/index.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import type { CutoffGrade } from '../academic-tracking.types.js';
import {
  assertCutoffCanBeCorrected,
  assertCutoffNotSubmitted,
  assertEditableRecordStatus,
  assertEnglishRecordCompletedForClosure,
  assertEnglishUpdateAllowed,
  assertMetricsAllowed,
  assertReadyForClosure,
  assertObservationsForRiskOrFailure,
  assertTrackingStatusTransition,
  assertWritablePeriod,
  detectSharpGradeDrop,
  validateCutoffInput,
} from './tracking-validation.rules.js';

const now = new Date('2026-08-01T12:00:00Z');

const period: AcademicPeriod = {
  id: 'period-1',
  code: '2026-2',
  startDate: new Date('2026-08-01T00:00:00.000-05:00'),
  endDate: new Date('2026-12-15T23:59:59.999-05:00'),
  gradeDeadline: new Date('2026-12-10T23:59:59.999-05:00'),
  gradeCutoffWindows: [],
  selfReportWindows: [],
  status: PeriodStatus.OPEN,
  createdAt: now,
  updatedAt: now,
};

const model: GradingModel = {
  id: 'm1',
  code: 'M1',
  name: 'Weighted',
  modelType: GradingModelType.CUTOFFS,
  active: true,
  createdAt: now,
  updatedAt: now,
};

function makeVersion(
  overrides: Partial<GradingModelVersion> = {},
): GradingModelVersion {
  return {
    id: 'v1',
    gradingModelId: 'm1',
    version: 1,
    sourceVersionId: null,
    status: GradingModelVersionStatus.PUBLISHED,
    publishedById: 'admin',
    publishedAt: now,
    scaleMin: 0,
    scaleMax: 5,
    decimals: 2,
    passingGrade: 3,
    riskThreshold: 3.3,
    periodicity: Periodicity.SEMIANNUAL,
    tracksAttendance: false,
    minAttendancePct: null,
    englishMode: EnglishMode.NOT_APPLICABLE,
    englishPassingGrade: null,
    tracksMerits: false,
    tracksFailedSubjects: false,
    maxFailedSubjects: null,
    cutoffConfig: {
      gradeType: CutoffGradeType.WEIGHTED,
      projectProgress: null,
      missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
    },
    singleGradeConfig: null,
    components: [
      { id: 'c1', position: 1, name: 'C1', weightPct: 30, required: true },
      { id: 'c2', position: 2, name: 'C2', weightPct: 30, required: true },
      { id: 'c3', position: 3, name: 'C3', weightPct: 40, required: true },
    ],
    promotionRules: [],
    riskRules: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeCutoff(overrides: Partial<CutoffGrade> = {}): CutoffGrade {
  return {
    id: 'cg-1',
    trackingRecordId: 'tr-1',
    componentId: 'c1',
    grade: 4.5,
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

describe('tracking-validation.rules', () => {
  it('requires an explicit decision for an optional cutoff and both final grades', () => {
    const version = makeVersion();
    version.components[2].required = false;
    const rows = [makeCutoff(), makeCutoff({ componentId: 'c2' })];
    const graded = { finalGrade: 0, normalizedGrade: 0 };
    expect(() => assertReadyForClosure(version, rows, graded)).toThrow(
      ConflictException,
    );
    rows.push(
      makeCutoff({
        componentId: 'c3',
        notGraded: true,
        grade: null,
        notGradedReason: 'Excused',
      }),
    );
    expect(() =>
      assertReadyForClosure(version, rows, { ...graded, finalGrade: null }),
    ).toThrow(ConflictException);
    expect(() =>
      assertReadyForClosure(version, rows, {
        ...graded,
        normalizedGrade: null,
      }),
    ).toThrow(ConflictException);
    expect(() => assertReadyForClosure(version, rows, graded)).not.toThrow();
  });
  it('allows optional progress for cumulative M2 without projecting its grade', () => {
    const version = makeVersion({
      cutoffConfig: {
        gradeType: CutoffGradeType.CUMULATIVE,
        projectProgress: null,
        missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
      },
    });
    const params = {
      model,
      version,
      component: version.components[0],
      existingCutoffs: [],
      period,
      forSubmission: true,
    };
    const input = { componentId: 'c1', cumulativeGrade: 3.8 };
    expect(validateCutoffInput({ ...params, input }).progressPct).toBeNull();
    expect(
      validateCutoffInput({ ...params, input: { ...input, progressPct: 40 } }),
    ).toMatchObject({ cumulativeGrade: 3.8, progressPct: 40 });
  });
  it('enforces writable period and editable record status', () => {
    expect(() => assertWritablePeriod(false)).toThrow(ConflictException);
    expect(() => assertWritablePeriod(true)).not.toThrow();

    expect(() =>
      assertEditableRecordStatus(TrackingRecordStatus.CLOSED),
    ).toThrow(ConflictException);
    expect(() =>
      assertEditableRecordStatus(TrackingRecordStatus.CLOSURE_REQUESTED),
    ).toThrow(ConflictException);
    expect(() =>
      assertEditableRecordStatus(TrackingRecordStatus.CORRECTION_PENDING),
    ).not.toThrow();
  });

  it('rejects grades outside scale, exceeding model decimals, and dates outside period', () => {
    const oneDecimalVersion = makeVersion({ decimals: 1 });
    expect(() =>
      validateCutoffInput({
        model,
        version: oneDecimalVersion,
        component: oneDecimalVersion.components[0],
        input: { componentId: 'c1', grade: 5.1, gradedOn: '2026-09-01' },
        existingCutoffs: [],
        period,
        forSubmission: true,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateCutoffInput({
        model,
        version: oneDecimalVersion,
        component: oneDecimalVersion.components[0],
        input: { componentId: 'c1', grade: 3.45, gradedOn: '2026-09-01' },
        existingCutoffs: [],
        period,
        forSubmission: true,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateCutoffInput({
        model,
        version: oneDecimalVersion,
        component: oneDecimalVersion.components[0],
        input: { componentId: 'c1', grade: 4.0, gradedOn: '2026-07-31' },
        existingCutoffs: [],
        period,
        forSubmission: true,
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects skipping cutoffs, non-increasing progressPct, and M3 projections above scaleMax', () => {
    const version = makeVersion({
      cutoffConfig: {
        gradeType: CutoffGradeType.PROGRESS,
        projectProgress: true,
        missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
      },
    });

    expect(() =>
      validateCutoffInput({
        model,
        version,
        component: version.components[1],
        input: { componentId: 'c2', cumulativeGrade: 2.5, progressPct: 60 },
        existingCutoffs: [],
        period,
        forSubmission: true,
      }),
    ).toThrow(ConflictException);

    // Projected 3.8 / 0.60 = 6.33 > scaleMax (5) -> 400.
    expect(() =>
      validateCutoffInput({
        model,
        version,
        component: version.components[0],
        input: { componentId: 'c1', cumulativeGrade: 3.8, progressPct: 60 },
        existingCutoffs: [],
        period,
        forSubmission: true,
      }),
    ).toThrow(BadRequestException);

    const existing = [
      makeCutoff({
        componentId: 'c1',
        grade: null,
        cumulativeGrade: 1.5,
        progressPct: 40,
      }),
    ];
    expect(() =>
      validateCutoffInput({
        model,
        version,
        component: version.components[1],
        input: { componentId: 'c2', cumulativeGrade: 2.5, progressPct: 40 },
        existingCutoffs: existing,
        period,
        forSubmission: true,
      }),
    ).toThrow(ConflictException);
  });

  it('locks submitted cutoffs and detects sharp drops only on CUTOFFS against SUBMITTED cutoffs', () => {
    const version = makeVersion();
    const firstSubmitted = makeCutoff({ componentId: 'c1', grade: 4.5 });
    const firstDraft = makeCutoff({
      componentId: 'c1',
      grade: 4.5,
      status: CutoffGradeStatus.DRAFT,
    });

    expect(() => assertCutoffNotSubmitted(firstSubmitted)).toThrow(
      ConflictException,
    );
    expect(() =>
      assertCutoffCanBeCorrected(
        makeCutoff({ correctionReason: 'Typo' }),
        'Typo',
      ),
    ).toThrow(ConflictException);

    // DRAFT prior cutoff never produces a sharp drop warning.
    expect(
      detectSharpGradeDrop({
        model,
        version,
        component: version.components[1],
        currentGrade: 2.0,
        notGraded: false,
        existingCutoffs: [firstDraft],
      }),
    ).toEqual([]);

    // SINGLE_GRADE models never emit SHARP_GRADE_DROP.
    const singleModel = { ...model, modelType: GradingModelType.SINGLE_GRADE };
    const singleVersion = makeVersion({
      cutoffConfig: null,
      singleGradeConfig: {
        mode: SingleGradeMode.AVERAGE,
        averageType: AverageType.SIMPLE,
      },
    });
    expect(
      detectSharpGradeDrop({
        model: singleModel,
        version: singleVersion,
        component: singleVersion.components[1],
        currentGrade: 1.0,
        notGraded: false,
        existingCutoffs: [firstSubmitted],
      }),
    ).toEqual([]);

    const sharpDrop = detectSharpGradeDrop({
      model,
      version,
      component: version.components[1],
      currentGrade: 3.4,
      notGraded: false,
      existingCutoffs: [firstSubmitted],
    });
    expect(sharpDrop).toHaveLength(1);
    expect(sharpDrop[0]).toMatchObject({
      code: TrackingWarningCode.SHARP_GRADE_DROP,
      previousGrade: 4.5,
      currentGrade: 3.4,
      drop: 1.1,
    });
  });

  it('rejects metrics disabled by the grading model', () => {
    const version = makeVersion({
      tracksAttendance: false,
      tracksFailedSubjects: false,
      tracksMerits: false,
    });
    expect(() => assertMetricsAllowed(version, { attendancePct: 90 })).toThrow(
      BadRequestException,
    );
    expect(() => assertMetricsAllowed(version, { failedSubjects: 1 })).toThrow(
      BadRequestException,
    );
    expect(() =>
      assertMetricsAllowed(version, { merits: 'Honor roll' }),
    ).toThrow(BadRequestException);
  });

  it('allows own English scale when EXTRACURRICULAR, rejects when not, and validates observations & transitions', () => {
    const noEnglish = makeVersion({ englishMode: EnglishMode.CURRICULAR });
    expect(() =>
      assertEnglishUpdateAllowed(noEnglish, { applies: true, grade: 4 }),
    ).toThrow(BadRequestException);

    const ownScaleEnglish = makeVersion({
      scaleMin: 0,
      scaleMax: 5,
      englishMode: EnglishMode.EXTRACURRICULAR,
      englishPassingGrade: 3.5,
    });
    expect(() =>
      assertEnglishUpdateAllowed(ownScaleEnglish, { applies: true, grade: 85 }),
    ).not.toThrow();

    expect(() =>
      assertObservationsForRiskOrFailure({
        academicStatus: AcademicStatus.AT_RISK,
        observations: '   ',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      assertTrackingStatusTransition({
        from: TrackingRecordStatus.OPEN,
        to: TrackingRecordStatus.CLOSED,
      }),
    ).toThrow(ConflictException);

    expect(() =>
      assertTrackingStatusTransition({
        from: TrackingRecordStatus.CLOSED,
        to: TrackingRecordStatus.CORRECTION_PENDING,
        reason: '',
      }),
    ).toThrow(BadRequestException);
  });

  it('requires completed extracurricular English before closure unless applies is false', () => {
    const curricular = makeVersion({ englishMode: EnglishMode.CURRICULAR });
    expect(() =>
      assertEnglishRecordCompletedForClosure(curricular, null),
    ).not.toThrow();

    const extra = makeVersion({
      englishMode: EnglishMode.EXTRACURRICULAR,
      englishPassingGrade: 3.5,
    });
    expect(() => assertEnglishRecordCompletedForClosure(extra, null)).toThrow(
      ConflictException,
    );
    expect(() =>
      assertEnglishRecordCompletedForClosure(extra, {
        id: 'eng-1',
        trackingRecordId: 'tr-1',
        applies: true,
        grade: null,
        passed: null,
        languageLevel: null,
        createdAt: now,
        updatedAt: now,
      }),
    ).toThrow(ConflictException);

    expect(() =>
      assertEnglishRecordCompletedForClosure(extra, {
        id: 'eng-1',
        trackingRecordId: 'tr-1',
        applies: false,
        grade: null,
        passed: null,
        languageLevel: null,
        createdAt: now,
        updatedAt: now,
      }),
    ).not.toThrow();

    expect(() =>
      assertEnglishRecordCompletedForClosure(extra, {
        id: 'eng-1',
        trackingRecordId: 'tr-1',
        applies: true,
        grade: 4.0,
        passed: true,
        languageLevel: 'B1',
        createdAt: now,
        updatedAt: now,
      }),
    ).not.toThrow();
  });
});
