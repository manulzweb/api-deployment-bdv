import { Injectable } from '@nestjs/common';
import {
  AcademicStatus,
  AverageType,
  CutoffGradeStatus,
  CutoffGradeType,
  GradingModelType,
  MissingCutoffPolicy,
  SingleGradeMode,
} from '../../../common/enums/index.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import type { CutoffGrade } from '../academic-tracking.types.js';
import {
  pickEntryGradeValue,
  usesCumulativeGrade,
} from './tracking-model-helpers.js';

type Decimal = Prisma.Decimal;
const Decimal = Prisma.Decimal;

export interface GradeCalculationInput {
  model: GradingModel;
  version: GradingModelVersion;
  cutoffGrades: readonly CutoffGrade[];
  attendancePct: number | null;
  failedSubjects: number | null;
}

export interface GradeCalculationResult {
  estimatedGrade: number | null;
  finalGrade: number | null;
  normalizedGrade: number | null;
  /** `null` while the period has no final grade and no risk: "En curso". */
  academicStatus: AcademicStatus | null;
}

/** Port for computing period grades and academic status from cutoffs and metrics. */
export abstract class GradeCalculator {
  abstract calculate(input: GradeCalculationInput): GradeCalculationResult;
}

type AggregateMode = 'estimated' | 'final';

interface IncludedEntry {
  position: number;
  weightPct: Decimal | null;
  value: Decimal;
  progressPct: Decimal | null;
}

interface ResolvedAggregateInputs {
  included: IncludedEntry[];
  excludedWeight: Decimal;
  hasNotGradedZeroFallback: boolean;
}

/** Decimal places of the `Decimal(5,2)` grade columns of `tracking_records`. */
const STORED_GRADE_DECIMALS = 2;

/**
 * Pure implementation of section 4.4 of the functional design (M1-M4, AVERAGE).
 *
 * Uses `Decimal` for all arithmetic and never rounds: the academic status is
 * decided on the exact grade (3.99 fails a 4.0 minimum). The returned grades
 * are truncated to the two decimals of the grade columns, so PostgreSQL has
 * nothing left to round and a stored grade never looks higher than it is.
 * Draft cutoffs (`DRAFT`) never participate in `estimatedGrade`, `finalGrade`,
 * or `academicStatus`.
 */
@Injectable()
export class PureGradeCalculator extends GradeCalculator {
  calculate(input: GradeCalculationInput): GradeCalculationResult {
    const { version, cutoffGrades } = input;
    const submitted = cutoffGrades.filter(
      (entry) => entry.status === CutoffGradeStatus.SUBMITTED,
    );

    const estimatedExact = computeAggregateGrade(input, submitted, 'estimated');
    const finalExact = areAllCutoffsSubmitted(version, submitted)
      ? computeAggregateGrade(input, submitted, 'final')
      : null;

    const estimatedGrade =
      estimatedExact === null ? null : clampToScale(estimatedExact, version);
    const finalGrade =
      finalExact === null ? null : clampToScale(finalExact, version);
    const normalizedGrade =
      finalGrade === null ? null : normalizeGrade(finalGrade, version);

    const academicStatus = determineAcademicStatus({
      version,
      estimatedGrade,
      finalGrade,
      attendancePct: input.attendancePct,
      failedSubjects: input.failedSubjects,
    });

    return {
      estimatedGrade: toStoredGrade(estimatedGrade),
      finalGrade: toStoredGrade(finalGrade),
      normalizedGrade: toStoredGrade(normalizedGrade),
      academicStatus,
    };
  }
}

/** Final grade exists only when every component of the model is SUBMITTED. */
function areAllCutoffsSubmitted(
  version: GradingModelVersion,
  submittedCutoffs: readonly CutoffGrade[],
): boolean {
  if (version.components.length === 0) return false;
  const submittedIds = new Set(
    submittedCutoffs.map((entry) => entry.componentId),
  );
  return version.components.every((component) =>
    submittedIds.has(component.id),
  );
}

function computeAggregateGrade(
  input: GradeCalculationInput,
  submitted: readonly CutoffGrade[],
  mode: AggregateMode,
): Decimal | null {
  const { model, version } = input;
  const resolved = resolveAggregateInputs(model, version, submitted, mode);

  if (usesCumulativeGrade(model, version)) {
    return computeCumulativeResult(version, resolved, mode);
  }
  if (resolved.included.length === 0) return null;

  if (model.modelType === GradingModelType.SINGLE_GRADE) {
    return computeSingleGrade(version, resolved.included);
  }
  return computeWeightedCutoffs(version, resolved, mode);
}

function resolveAggregateInputs(
  model: GradingModel,
  version: GradingModelVersion,
  submitted: readonly CutoffGrade[],
  mode: AggregateMode,
): ResolvedAggregateInputs {
  const policy =
    version.cutoffConfig?.missingCutoffPolicy ?? MissingCutoffPolicy.EXCLUDE;
  const zeroFallback = Decimal.max(0, toDecimal(version.scaleMin));
  const byComponentId = new Map(
    submitted.map((entry) => [entry.componentId, entry]),
  );

  const included: IncludedEntry[] = [];
  let excludedWeight = new Decimal(0);
  let hasNotGradedZeroFallback = false;

  for (const component of version.components) {
    const weightPct = toNullableDecimal(component.weightPct);
    const entry = byComponentId.get(component.id);

    if (!entry || entry.notGraded) {
      if (entry?.notGraded && policy === MissingCutoffPolicy.EXCLUDE) {
        excludedWeight = excludedWeight.plus(weightPct ?? 0);
      }
      if (shouldCountAsZero(entry, policy, mode)) {
        hasNotGradedZeroFallback = true;
        if (!usesCumulativeGrade(model, version)) {
          included.push({
            position: component.position,
            weightPct,
            value: zeroFallback,
            progressPct: toNullableDecimal(entry?.progressPct ?? null),
          });
        }
      }
      continue;
    }

    const rawValue = pickEntryGradeValue(model, version, entry);
    if (rawValue === null) continue;
    included.push({
      position: component.position,
      weightPct,
      value: toDecimal(rawValue),
      progressPct: toNullableDecimal(entry.progressPct),
    });
  }

  return { included, excludedWeight, hasNotGradedZeroFallback };
}

function shouldCountAsZero(
  entry: CutoffGrade | undefined,
  policy: MissingCutoffPolicy,
  mode: AggregateMode,
): boolean {
  if (policy !== MissingCutoffPolicy.ZERO) return false;
  return entry !== undefined || mode === 'final';
}

function computeCumulativeResult(
  version: GradingModelVersion,
  resolved: ResolvedAggregateInputs,
  mode: AggregateMode,
): Decimal | null {
  const latest = latestByPosition(resolved.included);
  if (!latest) {
    return resolved.hasNotGradedZeroFallback
      ? Decimal.max(0, toDecimal(version.scaleMin))
      : null;
  }

  const config = version.cutoffConfig;
  if (
    mode === 'estimated' &&
    config?.gradeType === CutoffGradeType.PROGRESS &&
    config.projectProgress === true &&
    latest.progressPct !== null &&
    latest.progressPct.greaterThan(0)
  ) {
    return latest.value.times(100).dividedBy(latest.progressPct);
  }
  return latest.value;
}

function computeSingleGrade(
  version: GradingModelVersion,
  included: readonly IncludedEntry[],
): Decimal | null {
  const config = version.singleGradeConfig;
  if (!config) return null;
  if (config.mode === SingleGradeMode.DIRECT) {
    return included[0]?.value ?? null;
  }
  if (config.averageType === AverageType.WEIGHTED) {
    return computeWeightedAverage(included);
  }
  const sum = included.reduce(
    (acc, item) => acc.plus(item.value),
    new Decimal(0),
  );
  return sum.dividedBy(included.length);
}

function computeWeightedCutoffs(
  version: GradingModelVersion,
  resolved: ResolvedAggregateInputs,
  mode: AggregateMode,
): Decimal | null {
  if (mode === 'estimated') {
    return computeWeightedAverage(resolved.included);
  }
  const configuredTotal = version.components.reduce(
    (sum, item) => sum.plus(item.weightPct ?? 0),
    new Decimal(0),
  );
  const denominator = configuredTotal.minus(resolved.excludedWeight);
  return computeWeightedAverage(resolved.included, denominator);
}

function computeWeightedAverage(
  items: readonly IncludedEntry[],
  denominatorOverride?: Decimal,
): Decimal | null {
  let loadedWeight = new Decimal(0);
  let weightedSum = new Decimal(0);
  for (const item of items) {
    const weight = item.weightPct ?? new Decimal(0);
    loadedWeight = loadedWeight.plus(weight);
    weightedSum = weightedSum.plus(item.value.times(weight));
  }
  const denominator = denominatorOverride ?? loadedWeight;
  if (denominator.lessThanOrEqualTo(0)) return null;
  return weightedSum.dividedBy(denominator);
}

function latestByPosition<T extends { position: number }>(
  items: readonly T[],
): T | undefined {
  return [...items].sort((a, b) => a.position - b.position).at(-1);
}

/** Keeps the exact grade inside the scale, without rounding it. */
function clampToScale(value: Decimal, version: GradingModelVersion): Decimal {
  return Decimal.min(
    toDecimal(version.scaleMax),
    Decimal.max(toDecimal(version.scaleMin), value),
  );
}

/** Exact 0-100 position of the exact grade in the scale. */
function normalizeGrade(grade: Decimal, version: GradingModelVersion): Decimal {
  const min = toDecimal(version.scaleMin);
  const span = toDecimal(version.scaleMax).minus(min);
  if (span.lessThanOrEqualTo(0)) return new Decimal(0);
  const normalized = grade.minus(min).dividedBy(span).times(100);
  return Decimal.min(100, Decimal.max(0, normalized));
}

/**
 * Truncates (never rounds) to the decimals of the grade columns: 3.996 is
 * stored as 3.99, not as the 4.00 PostgreSQL would round it to.
 */
function toStoredGrade(value: Decimal | null): number | null {
  if (value === null) return null;
  return value
    .toDecimalPlaces(STORED_GRADE_DECIMALS, Decimal.ROUND_DOWN)
    .toNumber();
}

function toDecimal(value: number): Decimal {
  return new Decimal(value);
}

function toNullableDecimal(value: number | null): Decimal | null {
  return value === null ? null : toDecimal(value);
}

/**
 * Section 4.4, on the exact (unrounded) grades: with NF, PASSED when
 * NF >= passing grade and failed subjects <= max, FAILED otherwise. Without
 * NF, AT_RISK when NE < threshold (or passing grade), low attendance or
 * excess failed subjects; null ("En curso") otherwise.
 */
function determineAcademicStatus(input: {
  version: GradingModelVersion;
  estimatedGrade: Decimal | null;
  finalGrade: Decimal | null;
  attendancePct: number | null;
  failedSubjects: number | null;
}): AcademicStatus | null {
  const { version, estimatedGrade, finalGrade, attendancePct, failedSubjects } =
    input;

  const tooManyFailed =
    version.tracksFailedSubjects &&
    version.maxFailedSubjects !== null &&
    failedSubjects !== null &&
    failedSubjects > version.maxFailedSubjects;

  if (finalGrade !== null) {
    const passes = finalGrade.greaterThanOrEqualTo(
      toDecimal(version.passingGrade),
    );
    return passes && !tooManyFailed
      ? AcademicStatus.PASSED
      : AcademicStatus.FAILED;
  }

  const lowAttendance =
    version.tracksAttendance &&
    version.minAttendancePct !== null &&
    attendancePct !== null &&
    attendancePct < version.minAttendancePct;
  const threshold = toDecimal(version.riskThreshold ?? version.passingGrade);
  const lowEstimate =
    estimatedGrade !== null && estimatedGrade.lessThan(threshold);

  if (lowEstimate || tooManyFailed || lowAttendance) {
    return AcademicStatus.AT_RISK;
  }
  return null;
}
