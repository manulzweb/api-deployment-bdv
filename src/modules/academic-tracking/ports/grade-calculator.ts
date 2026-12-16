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

/**
 * Port for computing period grades and academic status from recorded cutoffs
 * and metrics. Extracted so BDV-009 can share or replace the engine cleanly.
 */
export abstract class GradeCalculator {
  abstract calculate(input: GradeCalculationInput): GradeCalculationResult;
}

/**
 * Pure implementation of section 4.4 of the functional design (M1-M4, AVERAGE).
 *
 * Business rule (strict grading): every sum, average and normalization is done
 * with `Decimal`, never with binary floats. A student passes only when the exact
 * final grade is greater than or equal to the passing grade, and grades are
 * stored and shown TRUNCATED to the decimals of the model, never rounded up:
 * 2.99 is kept as 2.9 and fails, an exact 3.0 passes.
 */
@Injectable()
export class PureGradeCalculator extends GradeCalculator {
  calculate(input: GradeCalculationInput): GradeCalculationResult {
    const { version, cutoffGrades } = input;

    const estimatedExact = computeAggregateGrade(
      input,
      cutoffGrades,
      'estimated',
    );

    const submitted = cutoffGrades.filter(
      (entry) => entry.status === CutoffGradeStatus.SUBMITTED,
    );
    const finalExact = areAllCutoffsSubmitted(version, cutoffGrades)
      ? computeAggregateGrade(input, submitted, 'final')
      : null;

    const estimatedGrade =
      estimatedExact === null
        ? null
        : clampAndTruncate(estimatedExact, version);
    const finalGrade =
      finalExact === null ? null : clampAndTruncate(finalExact, version);
    const normalizedGrade =
      finalGrade === null ? null : normalizeGrade(finalGrade, version);

    const academicStatus = determineAcademicStatus({
      version,
      estimatedExact,
      finalExact,
      attendancePct: input.attendancePct,
      failedSubjects: input.failedSubjects,
    });

    return {
      estimatedGrade: estimatedGrade?.toNumber() ?? null,
      finalGrade: finalGrade?.toNumber() ?? null,
      normalizedGrade: normalizedGrade?.toNumber() ?? null,
      academicStatus,
    };
  }
}

type Aggregate = 'estimated' | 'final';

interface IncludedEntry {
  position: number;
  weightPct: Decimal | null;
  value: Decimal;
  progressPct: Decimal | null;
}

/**
 * There is a final grade only when every cutoff of the model is submitted. A
 * component marked as optional may stay out; if the model marks none as
 * required, all of them are.
 */
function areAllCutoffsSubmitted(
  version: GradingModelVersion,
  cutoffGrades: readonly CutoffGrade[],
): boolean {
  if (version.components.length === 0) return false;
  const submittedIds = new Set(
    cutoffGrades
      .filter((entry) => entry.status === CutoffGradeStatus.SUBMITTED)
      .map((entry) => entry.componentId),
  );
  const required = version.components.filter((component) => component.required);
  const mustBeSubmitted = required.length > 0 ? required : version.components;
  return mustBeSubmitted.every((component) => submittedIds.has(component.id));
}

function computeAggregateGrade(
  { model, version }: GradeCalculationInput,
  entries: readonly CutoffGrade[],
  aggregate: Aggregate,
): Decimal | null {
  const policy =
    version.cutoffConfig?.missingCutoffPolicy ?? MissingCutoffPolicy.EXCLUDE;
  const zeroFallback = Decimal.max(0, toDecimal(version.scaleMin));
  const byComponentId = new Map(
    entries.map((entry) => [entry.componentId, entry]),
  );

  const included: IncludedEntry[] = [];
  for (const component of version.components) {
    const weightPct = toNullableDecimal(component.weightPct);
    const entry = byComponentId.get(component.id);
    if (!entry || entry.notGraded) {
      // NE only averages the cutoffs loaded so far (section 4.4): a missing
      // cutoff stays out of it. When the model says so, a cutoff marked as not
      // graded, and in NF a missing one, counts as the minimum of the scale;
      // otherwise it is left out of the weights.
      const countsAsZero =
        policy === MissingCutoffPolicy.ZERO &&
        (entry !== undefined || aggregate === 'final');
      if (countsAsZero) {
        included.push({
          position: component.position,
          weightPct,
          value: zeroFallback,
          progressPct: toNullableDecimal(entry?.progressPct ?? null),
        });
      }
      continue;
    }

    const rawValue = resolveEntryGradeValue(model, version, entry);
    if (rawValue === null) continue;
    included.push({
      position: component.position,
      weightPct,
      value: toDecimal(rawValue),
      progressPct: toNullableDecimal(entry.progressPct),
    });
  }

  if (included.length === 0) return null;
  if (model.modelType === GradingModelType.SINGLE_GRADE) {
    return computeSingleGrade(version, included);
  }
  return computeCutoffsGrade(version, included);
}

function resolveEntryGradeValue(
  model: GradingModel,
  version: GradingModelVersion,
  entry: CutoffGrade,
): number | null {
  const usesCumulative =
    model.modelType === GradingModelType.CUTOFFS &&
    (version.cutoffConfig?.gradeType === CutoffGradeType.CUMULATIVE ||
      version.cutoffConfig?.gradeType === CutoffGradeType.PROGRESS);
  return usesCumulative
    ? (entry.cumulativeGrade ?? entry.grade)
    : (entry.grade ?? entry.cumulativeGrade);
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

function computeCutoffsGrade(
  version: GradingModelVersion,
  included: readonly IncludedEntry[],
): Decimal | null {
  const config = version.cutoffConfig;
  if (!config) return null;

  switch (config.gradeType) {
    case CutoffGradeType.WEIGHTED:
      return computeWeightedAverage(included);
    case CutoffGradeType.CUMULATIVE:
      return latestByPosition(included)?.value ?? null;
    case CutoffGradeType.PROGRESS: {
      const latest = latestByPosition(included);
      if (!latest) return null;
      if (
        config.projectProgress === true &&
        latest.progressPct !== null &&
        latest.progressPct.greaterThan(0)
      ) {
        return latest.value.times(100).dividedBy(latest.progressPct);
      }
      return latest.value;
    }
  }
}

function computeWeightedAverage(
  items: readonly IncludedEntry[],
): Decimal | null {
  let totalWeight = new Decimal(0);
  let weightedSum = new Decimal(0);
  for (const item of items) {
    const weight = item.weightPct ?? new Decimal(0);
    totalWeight = totalWeight.plus(weight);
    weightedSum = weightedSum.plus(item.value.times(weight));
  }
  if (totalWeight.lessThanOrEqualTo(0)) return null;
  return weightedSum.dividedBy(totalWeight);
}

function latestByPosition<T extends { position: number }>(
  items: readonly T[],
): T | undefined {
  return [...items].sort((a, b) => a.position - b.position).at(-1);
}

function clampAndTruncate(
  value: Decimal,
  version: GradingModelVersion,
): Decimal {
  const clamped = Decimal.min(
    toDecimal(version.scaleMax),
    Decimal.max(toDecimal(version.scaleMin), value),
  );
  return truncate(clamped, version.decimals);
}

function normalizeGrade(grade: Decimal, version: GradingModelVersion): Decimal {
  const min = toDecimal(version.scaleMin);
  const span = toDecimal(version.scaleMax).minus(min);
  if (span.lessThanOrEqualTo(0)) return new Decimal(0);
  const normalized = grade.minus(min).dividedBy(span).times(100);
  return truncate(Decimal.min(100, Decimal.max(0, normalized)), 2);
}

/** Cuts the extra decimals off, toward zero: 2.99 -> 2.9, never 3.0. */
function truncate(value: Decimal, decimals: number): Decimal {
  return value.toDecimalPlaces(decimals, Decimal.ROUND_DOWN);
}

/** From the shortest text of the number, so 0.08 is exactly 0.08. */
function toDecimal(value: number): Decimal {
  return new Decimal(value);
}

function toNullableDecimal(value: number | null): Decimal | null {
  return value === null ? null : toDecimal(value);
}

/**
 * Section 4.4, "Estado del periodo": with a final grade the period is PASSED
 * when NF >= passing grade and the failed subjects are within the maximum, and
 * FAILED otherwise; the risk threshold never turns a pass into AT_RISK. Without
 * a final grade it is AT_RISK when the estimate is below the threshold (or the
 * passing grade, when the model has none), attendance is low or too many
 * subjects are lost, and "En curso" (null) otherwise.
 */
function determineAcademicStatus(input: {
  version: GradingModelVersion;
  estimatedExact: Decimal | null;
  finalExact: Decimal | null;
  attendancePct: number | null;
  failedSubjects: number | null;
}): AcademicStatus | null {
  const { version, estimatedExact, finalExact, attendancePct, failedSubjects } =
    input;

  const tooManyFailed =
    version.tracksFailedSubjects &&
    version.maxFailedSubjects !== null &&
    failedSubjects !== null &&
    failedSubjects > version.maxFailedSubjects;

  if (finalExact !== null) {
    const passes = finalExact.greaterThanOrEqualTo(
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
    estimatedExact !== null && estimatedExact.lessThan(threshold);
  if (lowEstimate || tooManyFailed || lowAttendance) {
    return AcademicStatus.AT_RISK;
  }
  return null;
}
