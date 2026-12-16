import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  AcademicStatus,
  CutoffGradeStatus,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  GradingModelVersionStatus,
  MissingCutoffPolicy,
  PeriodStatus,
  Periodicity,
  TrackingRecordStatus,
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
  assertEnglishUpdateAllowed,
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

  it('rejects grades outside scale and dates outside the period', () => {
    const version = makeVersion();
    expect(() =>
      validateCutoffInput({
        model,
        version,
        component: version.components[0],
        input: { componentId: 'c1', grade: 5.1, gradedOn: '2026-09-01' },
        existingCutoffs: [],
        period,
        forSubmission: true,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateCutoffInput({
        model,
        version,
        component: version.components[0],
        input: { componentId: 'c1', grade: 4.0, gradedOn: '2026-07-31' },
        existingCutoffs: [],
        period,
        forSubmission: true,
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects skipping cutoffs and enforces strictly increasing progressPct', () => {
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

  it('locks submitted cutoffs and detects sharp drops > 20% of scale', () => {
    const version = makeVersion();
    const first = makeCutoff({ componentId: 'c1', grade: 4.5 });
    expect(() => assertCutoffNotSubmitted(first)).toThrow(ConflictException);
    expect(() =>
      assertCutoffCanBeCorrected(
        makeCutoff({ correctionReason: 'Typo' }),
        'Typo',
      ),
    ).toThrow(ConflictException);

    const exactOnePointDrop = detectSharpGradeDrop({
      model,
      version,
      component: version.components[1],
      currentGrade: 3.5,
      notGraded: false,
      existingCutoffs: [first],
    });
    expect(exactOnePointDrop).toEqual([]);

    const sharpDrop = detectSharpGradeDrop({
      model,
      version,
      component: version.components[1],
      currentGrade: 3.4,
      notGraded: false,
      existingCutoffs: [first],
    });
    expect(sharpDrop).toHaveLength(1);
    expect(sharpDrop[0]).toMatchObject({
      code: 'SHARP_GRADE_DROP',
      previousGrade: 4.5,
      currentGrade: 3.4,
      drop: 1.1,
    });
  });

  it('validates conditional English, mandatory observations and state transitions', () => {
    const noEnglish = makeVersion({ englishMode: EnglishMode.CURRICULAR });
    expect(() =>
      assertEnglishUpdateAllowed(noEnglish, { applies: true, grade: 4 }),
    ).toThrow(BadRequestException);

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
});
