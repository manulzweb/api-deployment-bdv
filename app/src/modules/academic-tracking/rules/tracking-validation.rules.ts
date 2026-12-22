import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  AcademicStatus,
  CutoffGradeStatus,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  TrackingRecordStatus,
  TrackingWarningCode,
} from '../../../common/enums/index.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import type {
  CalendarDate,
  CutoffGrade,
  EnglishRecord,
  TrackingRecord,
  TrackingWarning,
} from '../academic-tracking.types.js';
import type { UpdateTrackingMetricsDto } from '../dto/update-tracking-metrics.dto.js';
import {
  pickEntryGradeValue,
  usesCumulativeGrade,
} from './tracking-model-helpers.js';

const Decimal = Prisma.Decimal;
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

export interface ValidatedCutoffValues {
  grade: number | null;
  cumulativeGrade: number | null;
  progressPct: number | null;
  notGraded: boolean;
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
 * Validates grade values, model decimals, scale bounds, cutoff dates, strict
 * cutoff order, increasing progress percentage and M3 projection limits.
 */
export function validateCutoffInput(params: {
  model: GradingModel;
  version: GradingModelVersion;
  component: GradingComponent;
  input: CutoffInputValues;
  existingCutoffs: readonly CutoffGrade[];
  period: AcademicPeriod;
  forSubmission: boolean;
}): ValidatedCutoffValues {
  assertGradedDateWithinPeriod(params.input.gradedOn, params.period);
  assertCutoffSequence(params);

  if (params.input.notGraded ?? false) {
    return validateNotGradedCutoff(params.input);
  }
  return validateGradedCutoff(params);
}

function validateNotGradedCutoff(
  input: CutoffInputValues,
): ValidatedCutoffValues {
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

function validateGradedCutoff(params: {
  model: GradingModel;
  version: GradingModelVersion;
  component: GradingComponent;
  input: CutoffInputValues;
  existingCutoffs: readonly CutoffGrade[];
  forSubmission: boolean;
}): ValidatedCutoffValues {
  const { model, version, component, input, existingCutoffs, forSubmission } =
    params;
  const cumulative = usesCumulativeGrade(model, version);
  const numericGrade = cumulative
    ? (input.cumulativeGrade ?? input.grade ?? null)
    : (input.grade ?? input.cumulativeGrade ?? null);

  if (forSubmission && numericGrade === null) {
    throw new BadRequestException(
      'A grade value is required to submit a graded cutoff.',
    );
  }
  if (numericGrade !== null) {
    assertGradeInScale(numericGrade, version);
    assertGradePrecision(numericGrade, version.decimals);
  }

  const progressPct = validateProgressPct({
    model,
    version,
    component,
    progressPct: input.progressPct ?? null,
    numericGrade,
    existingCutoffs,
    forSubmission,
  });

  return {
    grade: cumulative ? null : numericGrade,
    cumulativeGrade: cumulative ? numericGrade : null,
    progressPct,
    notGraded: false,
  };
}

function assertGradeInScale(value: number, version: GradingModelVersion): void {
  if (value < version.scaleMin || value > version.scaleMax) {
    throw new BadRequestException(
      `Grade ${value} is outside the model scale (${version.scaleMin} to ${version.scaleMax}).`,
    );
  }
}

function assertGradePrecision(value: number, maxDecimals: number): void {
  if (new Decimal(value).decimalPlaces() > maxDecimals) {
    throw new BadRequestException(
      `Grade ${value} exceeds the model precision of ${maxDecimals} decimal place(s).`,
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

/** Optional cutoffs also need a submitted grade or an explicit missing-grade decision. */
export function assertReadyForClosure(
  version: GradingModelVersion,
  cutoffGrades: readonly CutoffGrade[],
  record: Pick<TrackingRecord, 'finalGrade' | 'normalizedGrade'>,
): void {
  const submittedIds = new Set(
    cutoffGrades
      .filter((entry) => entry.status === CutoffGradeStatus.SUBMITTED)
      .map((entry) => entry.componentId),
  );
  const missing = version.components.filter(
    (component) => !submittedIds.has(component.id),
  );
  if (missing.length > 0) {
    const names = missing.map((item) => item.name).join(', ');
    throw new ConflictException(
      `Cannot request or approve closure with pending cutoffs: ${names}.`,
    );
  }
  if (record.finalGrade === null || record.normalizedGrade === null) {
    throw new ConflictException(
      'Closure requires both final and normalized grades.',
    );
  }
}

/** Ensures extracurricular English has been completed before closing a record. */
export function assertEnglishRecordCompletedForClosure(
  version: GradingModelVersion,
  englishRecord: EnglishRecord | null,
): void {
  if (version.englishMode !== EnglishMode.EXTRACURRICULAR) {
    return;
  }
  if (!englishRecord) {
    throw new ConflictException(
      'Cannot request or approve closure without recording extracurricular English.',
    );
  }
  if (
    englishRecord.applies &&
    (englishRecord.grade === null || englishRecord.passed === null)
  ) {
    throw new ConflictException(
      'Cannot request or approve closure without a grade for extracurricular English.',
    );
  }
}

/** Rejects metrics that the grading model version does not configure. */
export function assertMetricsAllowed(
  version: GradingModelVersion,
  dto: Pick<
    UpdateTrackingMetricsDto,
    'attendancePct' | 'failedSubjects' | 'merits'
  >,
): void {
  if (dto.attendancePct !== undefined && !version.tracksAttendance) {
    throw new BadRequestException(
      'Attendance is not tracked by this grading model version.',
    );
  }
  if (dto.failedSubjects !== undefined && !version.tracksFailedSubjects) {
    throw new BadRequestException(
      'Failed subjects are not tracked by this grading model version.',
    );
  }
  if (dto.merits !== undefined && !version.tracksMerits) {
    throw new BadRequestException(
      'Merits are not tracked by this grading model version.',
    );
  }
}

/** Validates conditional English updates without constraining to the academic scale. */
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
    englishInput.grade !== null &&
    englishInput.grade < 0
  ) {
    throw new BadRequestException('English grade must be zero or positive.');
  }
}

/** Emits a warning if a CUTOFFS grade drops > 20% vs the previous SUBMITTED cutoff. */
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
  if (
    model.modelType !== GradingModelType.CUTOFFS ||
    notGraded ||
    currentGrade === null ||
    component.position <= 1
  ) {
    return [];
  }

  const previous = findPreviousSubmittedCutoff(
    version,
    component.position,
    existingCutoffs,
  );
  if (!previous) return [];

  const previousGrade = pickEntryGradeValue(model, version, previous);
  if (previousGrade === null) return [];

  const dropDecimal = new Decimal(previousGrade).minus(currentGrade);
  const threshold = new Decimal(version.scaleMax)
    .minus(version.scaleMin)
    .times(SHARP_DROP_SCALE_RATIO);
  if (dropDecimal.lessThanOrEqualTo(threshold)) return [];

  const drop = dropDecimal.toDecimalPlaces(2).toNumber();
  return [
    {
      code: TrackingWarningCode.SHARP_GRADE_DROP,
      message: `Grade dropped by ${drop} points compared to the previous cutoff (${previousGrade} -> ${currentGrade}).`,
      componentId: component.id,
      previousGrade,
      currentGrade,
      drop,
    },
  ];
}

function findPreviousSubmittedCutoff(
  version: GradingModelVersion,
  currentPosition: number,
  existingCutoffs: readonly CutoffGrade[],
): CutoffGrade | undefined {
  const positions = new Map(
    version.components.map((item) => [item.id, item.position]),
  );
  return existingCutoffs
    .filter((entry) => {
      const pos = positions.get(entry.componentId);
      return (
        entry.status === CutoffGradeStatus.SUBMITTED &&
        !entry.notGraded &&
        pos !== undefined &&
        pos < currentPosition
      );
    })
    .sort(
      (a, b) =>
        (positions.get(a.componentId) ?? 0) -
        (positions.get(b.componentId) ?? 0),
    )
    .at(-1);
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
      code: TrackingWarningCode.LOW_ATTENDANCE,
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
  numericGrade: number | null;
  existingCutoffs: readonly CutoffGrade[];
  forSubmission: boolean;
}): number | null {
  const { model, version, progressPct, numericGrade, forSubmission } = params;
  const isProgressModel =
    model.modelType === GradingModelType.CUTOFFS &&
    version.cutoffConfig?.gradeType === CutoffGradeType.PROGRESS;

  if (!usesCumulativeGrade(model, version)) {
    if (progressPct !== null) {
      throw new BadRequestException(
        'progressPct is only accepted for cumulative or progress grading models.',
      );
    }
    return null;
  }

  if (progressPct === null) {
    if (forSubmission && isProgressModel) {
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

  assertIncreasingProgress(params);
  if (isProgressModel)
    assertProjectedGradeWithinScale(version, numericGrade, progressPct);
  return progressPct;
}

function assertIncreasingProgress(params: {
  version: GradingModelVersion;
  component: GradingComponent;
  progressPct: number | null;
  existingCutoffs: readonly CutoffGrade[];
}): void {
  const { version, component, progressPct, existingCutoffs } = params;
  if (progressPct === null) return;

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
}

function assertProjectedGradeWithinScale(
  version: GradingModelVersion,
  numericGrade: number | null,
  progressPct: number,
): void {
  if (version.cutoffConfig?.projectProgress !== true || numericGrade === null) {
    return;
  }
  const projected = new Decimal(numericGrade).times(100).dividedBy(progressPct);
  if (projected.greaterThan(version.scaleMax)) {
    throw new BadRequestException(
      `Projected grade (${projected.toDecimalPlaces(2).toString()}) exceeds scaleMax (${version.scaleMax}) for ${progressPct}% progress.`,
    );
  }
}

function toColombiaCalendarDate(date: Date): CalendarDate {
  return new Date(date.getTime() - COLOMBIA_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
}
