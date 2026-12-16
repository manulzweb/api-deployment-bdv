import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  CutoffGradeStatus,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  TrackingRecordStatus,
  AcademicStatus,
} from '../../../common/enums/index.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import type {
  CalendarDate,
  CutoffGrade,
  TrackingWarning,
} from '../academic-tracking.types.js';

const SHARP_DROP_SCALE_RATIO = 0.2;
const COLOMBIA_OFFSET_MS = 5 * 60 * 60 * 1000;

export type GradingComponent = GradingModelVersion['components'][number];

export interface CutoffInputValues {
  componentId: string;
  grade?: number | null;
  cumulativeGrade?: number | null;
  progressPct?: number | null;
  gradedOn?: CalendarDate | null;
  notGraded?: boolean;
  notGradedReason?: string | null;
  notes?: string | null;
  observations?: string | null;
  submit?: boolean;
}

/** Ensures the academic period accepts grade writes for this IES. */
export function assertWritablePeriod(canWrite: boolean): void {
  if (!canWrite) {
    throw new ConflictException(
      'Grades cannot be modified because the academic period is closed or past the deadline for this IES.',
    );
  }
}

/** Only OPEN or CORRECTION_PENDING records accept grade or metric edits. */
export function assertEditableRecordStatus(status: TrackingRecordStatus): void {
  if (
    status === TrackingRecordStatus.OPEN ||
    status === TrackingRecordStatus.CORRECTION_PENDING
  ) {
    return;
  }
  throw new ConflictException(
    `The tracking record is ${status} and cannot be edited.`,
  );
}

/** Resolves the target component inside the tracking record's model version. */
export function assertComponentInVersion(
  componentId: string,
  version: GradingModelVersion,
): GradingComponent {
  const component = version.components.find((item) => item.id === componentId);
  if (!component) {
    throw new BadRequestException(
      `Component "${componentId}" does not belong to grading model version "${version.id}".`,
    );
  }
  return component;
}

/** Prevents overwriting a SUBMITTED cutoff without using the correction flow. */
export function assertCutoffNotSubmitted(existing?: CutoffGrade): void {
  if (existing?.status === CutoffGradeStatus.SUBMITTED) {
    throw new ConflictException(
      'A submitted cutoff grade is locked; use the correction endpoint with a mandatory reason.',
    );
  }
}

/** Validates preconditions to correct a SUBMITTED cutoff grade. */
export function assertCutoffCanBeCorrected(
  existing: CutoffGrade | undefined,
  correctionReason: string,
): asserts existing is CutoffGrade {
  if (!existing) {
    throw new NotFoundException('Cutoff grade does not exist.');
  }
  if (existing.status !== CutoffGradeStatus.SUBMITTED) {
    throw new ConflictException(
      'Only a SUBMITTED cutoff grade requires a correction flow.',
    );
  }
  if (
    existing.correctionReason !== null &&
    existing.correctionReason.trim() === correctionReason.trim()
  ) {
    throw new ConflictException(
      'The new correction reason must differ from the previous correction reason.',
    );
  }
}

/**
 * Validates grade values, scale bounds, cutoff dates within period, strict
 * cutoff order and increasing progress percentage.
 */
export function validateCutoffInput(params: {
  model: GradingModel;
  version: GradingModelVersion;
  component: GradingComponent;
  input: CutoffInputValues;
  existingCutoffs: readonly CutoffGrade[];
  period: AcademicPeriod;
  forSubmission: boolean;
}): {
  grade: number | null;
  cumulativeGrade: number | null;
  progressPct: number | null;
  notGraded: boolean;
} {
  const {
    model,
    version,
    component,
    input,
    existingCutoffs,
    period,
    forSubmission,
  } = params;
  const notGraded = input.notGraded ?? false;

  assertGradedDateWithinPeriod(input.gradedOn, period);
  assertCutoffSequence({
    model,
    version,
    component,
    existingCutoffs,
    forSubmission,
  });

  if (notGraded) {
    if (
      (input.grade !== undefined && input.grade !== null) ||
      (input.cumulativeGrade !== undefined && input.cumulativeGrade !== null)
    ) {
      throw new BadRequestException(
        'A cutoff marked as notGraded cannot include a grade value.',
      );
    }
    if (!input.notGradedReason?.trim()) {
      throw new BadRequestException(
        'notGradedReason is required when notGraded is true.',
      );
    }
    return {
      grade: null,
      cumulativeGrade: null,
      progressPct: null,
      notGraded: true,
    };
  }

  const usesCumulative =
    model.modelType === GradingModelType.CUTOFFS &&
    (version.cutoffConfig?.gradeType === CutoffGradeType.CUMULATIVE ||
      version.cutoffConfig?.gradeType === CutoffGradeType.PROGRESS);

  const numericGrade = usesCumulative
    ? (input.cumulativeGrade ?? input.grade ?? null)
    : (input.grade ?? input.cumulativeGrade ?? null);

  if (forSubmission && numericGrade === null) {
    throw new BadRequestException(
      'A grade value is required to submit a graded cutoff.',
    );
  }
  if (numericGrade !== null) {
    assertGradeInScale(numericGrade, version);
  }

  const progressPct = validateProgressPct({
    model,
    version,
    component,
    progressPct: input.progressPct ?? null,
    existingCutoffs,
    forSubmission,
  });

  return usesCumulative
    ? {
        grade: null,
        cumulativeGrade: numericGrade,
        progressPct,
        notGraded: false,
      }
    : {
        grade: numericGrade,
        cumulativeGrade: null,
        progressPct,
        notGraded: false,
      };
}

/** Validates that a grade is inside `[scaleMin, scaleMax]`. */
function assertGradeInScale(value: number, version: GradingModelVersion): void {
  if (value < version.scaleMin || value > version.scaleMax) {
    throw new BadRequestException(
      `Grade ${value} is outside the model scale (${version.scaleMin} to ${version.scaleMax}).`,
    );
  }
}

/** Enforces non-empty observations when academic status is AT_RISK or FAILED. */
export function assertObservationsForRiskOrFailure(params: {
  academicStatus: AcademicStatus | null;
  observations: string | null;
}): void {
  if (
    params.academicStatus !== AcademicStatus.AT_RISK &&
    params.academicStatus !== AcademicStatus.FAILED
  ) {
    return;
  }
  if (!params.observations?.trim()) {
    throw new BadRequestException(
      'Observations are mandatory when the academic status is AT_RISK or FAILED.',
    );
  }
}

/**
 * Enforces that all required components of the model version are SUBMITTED.
 * When the model marks none as required, every component is: the record has no
 * final grade until all its cutoffs are loaded (section 4.4).
 */
export function assertAllRequiredCutoffsSubmitted(
  version: GradingModelVersion,
  cutoffGrades: readonly CutoffGrade[],
): void {
  const submittedIds = new Set(
    cutoffGrades
      .filter((entry) => entry.status === CutoffGradeStatus.SUBMITTED)
      .map((entry) => entry.componentId),
  );
  const required = version.components.filter((component) => component.required);
  const mustBeSubmitted = required.length > 0 ? required : version.components;
  const missing = mustBeSubmitted.filter(
    (component) => !submittedIds.has(component.id),
  );
  if (missing.length > 0) {
    const names = missing.map((item) => item.name).join(', ');
    throw new ConflictException(
      `Cannot request or approve closure with pending required components: ${names}.`,
    );
  }
}

/** Validates conditional English module updates against model configuration. */
export function assertEnglishUpdateAllowed(
  version: GradingModelVersion,
  englishInput: { applies: boolean; grade?: number | null } | undefined,
): void {
  if (!englishInput) return;
  if (version.englishMode !== EnglishMode.EXTRACURRICULAR) {
    throw new BadRequestException(
      'English module can only be recorded when the grading model configures English as EXTRACURRICULAR.',
    );
  }
  if (
    englishInput.applies &&
    englishInput.grade !== undefined &&
    englishInput.grade !== null
  ) {
    assertGradeInScale(englishInput.grade, version);
  }
}

/** Detects a sharp grade drop (> 20% of scale, i.e., > 1.0 on 0-5 scale) vs previous cutoff. */
export function detectSharpGradeDrop(params: {
  model: GradingModel;
  version: GradingModelVersion;
  component: GradingComponent;
  currentGrade: number | null;
  notGraded: boolean;
  existingCutoffs: readonly CutoffGrade[];
}): TrackingWarning[] {
  const {
    model,
    version,
    component,
    currentGrade,
    notGraded,
    existingCutoffs,
  } = params;
  if (notGraded || currentGrade === null || component.position <= 1) {
    return [];
  }

  const componentPositions = new Map(
    version.components.map((item) => [item.id, item.position]),
  );
  const usesCumulative =
    model.modelType === GradingModelType.CUTOFFS &&
    (version.cutoffConfig?.gradeType === CutoffGradeType.CUMULATIVE ||
      version.cutoffConfig?.gradeType === CutoffGradeType.PROGRESS);

  const previousEntries = existingCutoffs
    .filter((entry) => {
      const pos = componentPositions.get(entry.componentId);
      return pos !== undefined && pos < component.position && !entry.notGraded;
    })
    .sort(
      (a, b) =>
        (componentPositions.get(a.componentId) ?? 0) -
        (componentPositions.get(b.componentId) ?? 0),
    );

  const previous = previousEntries.at(-1);
  if (!previous) return [];

  const previousGrade = usesCumulative
    ? (previous.cumulativeGrade ?? previous.grade)
    : (previous.grade ?? previous.cumulativeGrade);
  if (previousGrade === null) return [];

  const dropCents = toCents(previousGrade) - toCents(currentGrade);
  const thresholdCents = toCents(
    SHARP_DROP_SCALE_RATIO * (version.scaleMax - version.scaleMin),
  );
  if (dropCents <= thresholdCents) {
    return [];
  }

  const drop = dropCents / 100;
  return [
    {
      code: 'SHARP_GRADE_DROP',
      message: `Grade dropped by ${drop} compared to the previous cutoff (${previousGrade} -> ${currentGrade}).`,
      componentId: component.id,
      previousGrade,
      currentGrade,
      drop,
    },
  ];
}

/** Emits a non-blocking warning if attendance falls below the model minimum. */
export function detectLowAttendanceWarning(
  version: GradingModelVersion,
  attendancePct: number | null,
): TrackingWarning[] {
  if (
    !version.tracksAttendance ||
    version.minAttendancePct === null ||
    attendancePct === null ||
    attendancePct >= version.minAttendancePct
  ) {
    return [];
  }
  return [
    {
      code: 'LOW_ATTENDANCE',
      message: `Attendance (${attendancePct}%) is below the minimum required (${version.minAttendancePct}%).`,
    },
  ];
}

/** Validates tracking record status transitions against the state machine. */
export function assertTrackingStatusTransition(params: {
  from: TrackingRecordStatus;
  to: TrackingRecordStatus;
  reason?: string | null;
}): void {
  const { from, to, reason } = params;
  const allowedTargets: Record<TrackingRecordStatus, TrackingRecordStatus[]> = {
    [TrackingRecordStatus.OPEN]: [TrackingRecordStatus.CLOSURE_REQUESTED],
    [TrackingRecordStatus.CORRECTION_PENDING]: [
      TrackingRecordStatus.CLOSURE_REQUESTED,
    ],
    [TrackingRecordStatus.CLOSURE_REQUESTED]: [
      TrackingRecordStatus.CLOSED,
      TrackingRecordStatus.CORRECTION_PENDING,
    ],
    [TrackingRecordStatus.CLOSED]: [TrackingRecordStatus.CORRECTION_PENDING],
  };

  if (!allowedTargets[from].includes(to)) {
    throw new ConflictException(
      `Tracking record cannot transition from ${from} to ${to}.`,
    );
  }
  if (to === TrackingRecordStatus.CORRECTION_PENDING && !reason?.trim()) {
    throw new BadRequestException(
      'A reason is mandatory when returning a tracking record for correction.',
    );
  }
}

function assertGradedDateWithinPeriod(
  gradedOn: CalendarDate | null | undefined,
  period: AcademicPeriod,
): void {
  if (!gradedOn) return;
  const startDay = toColombiaCalendarDate(period.startDate);
  const endDay = toColombiaCalendarDate(period.endDate);
  if (gradedOn < startDay || gradedOn > endDay) {
    throw new BadRequestException(
      `gradedOn (${gradedOn}) must fall within the academic period (${startDay} to ${endDay}).`,
    );
  }
}

function assertCutoffSequence(params: {
  model: GradingModel;
  version: GradingModelVersion;
  component: GradingComponent;
  existingCutoffs: readonly CutoffGrade[];
  forSubmission: boolean;
}): void {
  const { model, version, component, existingCutoffs, forSubmission } = params;
  if (model.modelType !== GradingModelType.CUTOFFS || component.position <= 1) {
    return;
  }

  const byComponentId = new Map(
    existingCutoffs.map((entry) => [entry.componentId, entry]),
  );
  const earlierComponents = version.components.filter(
    (item) => item.position < component.position,
  );

  for (const earlier of earlierComponents) {
    const entry = byComponentId.get(earlier.id);
    if (!entry) {
      throw new ConflictException(
        `Cutoff "${earlier.name}" (position ${earlier.position}) must be registered before position ${component.position}.`,
      );
    }
    if (
      forSubmission &&
      earlier.required &&
      entry.status !== CutoffGradeStatus.SUBMITTED
    ) {
      throw new ConflictException(
        `Required cutoff "${earlier.name}" (position ${earlier.position}) must be submitted before submitting position ${component.position}.`,
      );
    }
  }
}

function validateProgressPct(params: {
  model: GradingModel;
  version: GradingModelVersion;
  component: GradingComponent;
  progressPct: number | null;
  existingCutoffs: readonly CutoffGrade[];
  forSubmission: boolean;
}): number | null {
  const {
    model,
    version,
    component,
    progressPct,
    existingCutoffs,
    forSubmission,
  } = params;
  const isProgressModel =
    model.modelType === GradingModelType.CUTOFFS &&
    version.cutoffConfig?.gradeType === CutoffGradeType.PROGRESS;

  if (!isProgressModel) {
    if (progressPct !== null) {
      throw new BadRequestException(
        'progressPct is only accepted for PROGRESS grading models.',
      );
    }
    return null;
  }

  if (progressPct === null) {
    if (forSubmission) {
      throw new BadRequestException(
        'progressPct is required for PROGRESS grading models.',
      );
    }
    return null;
  }
  if (progressPct <= 0 || progressPct > 100) {
    throw new BadRequestException(
      'progressPct must be greater than 0 and at most 100.',
    );
  }

  const positions = new Map(
    version.components.map((item) => [item.id, item.position]),
  );
  for (const entry of existingCutoffs) {
    if (entry.componentId === component.id || entry.progressPct === null) {
      continue;
    }
    const pos = positions.get(entry.componentId);
    if (pos === undefined) continue;
    if (pos < component.position && progressPct <= entry.progressPct) {
      throw new ConflictException(
        `progressPct (${progressPct}%) must be strictly greater than cutoff ${pos} (${entry.progressPct}%).`,
      );
    }
    if (pos > component.position && progressPct >= entry.progressPct) {
      throw new ConflictException(
        `progressPct (${progressPct}%) must be strictly less than cutoff ${pos} (${entry.progressPct}%).`,
      );
    }
  }

  return progressPct;
}

function toColombiaCalendarDate(date: Date): CalendarDate {
  return new Date(date.getTime() - COLOMBIA_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
}

function toCents(value: number): number {
  return Math.round(value * 100);
}
