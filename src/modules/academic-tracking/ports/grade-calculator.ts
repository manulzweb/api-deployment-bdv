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
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import type { CutoffGrade } from '../academic-tracking.types.js';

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
  academicStatus: AcademicStatus | null;
}

/**
 * Port for computing period grades and academic status from recorded cutoffs
 * and metrics. Extracted so BDV-009 can share or replace the engine cleanly.
 */
export abstract class GradeCalculator {
  abstract calculate(input: GradeCalculationInput): GradeCalculationResult;
}

/** Pure implementation of section 4.4 of the functional design (M1-M4, AVERAGE). */
@Injectable()
export class PureGradeCalculator extends GradeCalculator {
  calculate(input: GradeCalculationInput): GradeCalculationResult {
    const { version, cutoffGrades } = input;
    const isComplete = areRequiredComponentsSubmitted(version, cutoffGrades);

    const estimatedRaw = computeAggregateGrade(
      input,
      cutoffGrades,
      /* includeMissingAsZero */ false,
    );
    const estimatedGrade =
      estimatedRaw === null ? null : clampAndRound(estimatedRaw, version);

    const submitted = cutoffGrades.filter(
      (entry) => entry.status === CutoffGradeStatus.SUBMITTED,
    );
    const finalRaw = isComplete
      ? computeAggregateGrade(input, submitted, /* includeMissingAsZero */ true)
      : null;
    const finalGrade =
      finalRaw === null ? null : clampAndRound(finalRaw, version);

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
      estimatedGrade,
      finalGrade,
      normalizedGrade,
      academicStatus,
    };
  }
}

interface ResolvedComponentEntry {
  position: number;
  weightPct: number | null;
  value: number | null;
  progressPct: number | null;
  excluded: boolean;
}

function areRequiredComponentsSubmitted(
  version: GradingModelVersion,
  cutoffGrades: readonly CutoffGrade[],
): boolean {
  const submittedIds = new Set(
    cutoffGrades
      .filter((entry) => entry.status === CutoffGradeStatus.SUBMITTED)
      .map((entry) => entry.componentId),
  );
  const required = version.components.filter((component) => component.required);
  if (required.length === 0) {
    return submittedIds.size > 0;
  }
  return required.every((component) => submittedIds.has(component.id));
}

function computeAggregateGrade(
  { model, version }: GradeCalculationInput,
  entries: readonly CutoffGrade[],
  includeMissingAsZero: boolean,
): number | null {
  const policy =
    version.cutoffConfig?.missingCutoffPolicy ?? MissingCutoffPolicy.EXCLUDE;
  const zeroFallback = Math.max(0, version.scaleMin);
  const byComponentId = new Map(
    entries.map((entry) => [entry.componentId, entry]),
  );

  const resolved: ResolvedComponentEntry[] = [];
  for (const component of version.components) {
    const entry = byComponentId.get(component.id);
    if (!entry) {
      if (includeMissingAsZero && policy === MissingCutoffPolicy.ZERO) {
        resolved.push({
          position: component.position,
          weightPct: component.weightPct,
          value: zeroFallback,
          progressPct: null,
          excluded: false,
        });
      }
      continue;
    }

    if (entry.notGraded) {
      resolved.push({
        position: component.position,
        weightPct: component.weightPct,
        value: policy === MissingCutoffPolicy.ZERO ? zeroFallback : null,
        progressPct: entry.progressPct,
        excluded: policy !== MissingCutoffPolicy.ZERO,
      });
      continue;
    }

    const rawValue = resolveEntryGradeValue(model, version, entry);
    if (rawValue === null) continue;

    resolved.push({
      position: component.position,
      weightPct: component.weightPct,
      value: rawValue,
      progressPct: entry.progressPct,
      excluded: false,
    });
  }

  const included = resolved.filter(
    (item): item is ResolvedComponentEntry & { value: number } =>
      !item.excluded && item.value !== null,
  );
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
  included: ReadonlyArray<ResolvedComponentEntry & { value: number }>,
): number | null {
  const config = version.singleGradeConfig;
  if (!config) return null;
  if (config.mode === SingleGradeMode.DIRECT) {
    return included[0]?.value ?? null;
  }
  if (config.averageType === AverageType.WEIGHTED) {
    return computeWeightedAverage(included);
  }
  const sum = included.reduce((acc, item) => acc + item.value, 0);
  return sum / included.length;
}

function computeCutoffsGrade(
  version: GradingModelVersion,
  included: ReadonlyArray<ResolvedComponentEntry & { value: number }>,
): number | null {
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
        latest.progressPct > 0
      ) {
        return latest.value / (latest.progressPct / 100);
      }
      return latest.value;
    }
  }
}

function computeWeightedAverage(
  items: ReadonlyArray<{ value: number; weightPct: number | null }>,
): number | null {
  const totalWeight = items.reduce(
    (sum, item) => sum + (item.weightPct ?? 0),
    0,
  );
  if (totalWeight <= 0) return null;
  const weightedSum = items.reduce(
    (sum, item) => sum + item.value * (item.weightPct ?? 0),
    0,
  );
  return weightedSum / totalWeight;
}

function latestByPosition<T extends { position: number }>(
  items: readonly T[],
): T | undefined {
  return [...items].sort((a, b) => a.position - b.position).at(-1);
}

function clampAndRound(value: number, version: GradingModelVersion): number {
  const rounded = roundDecimals(value, version.decimals);
  return Math.min(version.scaleMax, Math.max(version.scaleMin, rounded));
}

function normalizeGrade(grade: number, version: GradingModelVersion): number {
  const span = version.scaleMax - version.scaleMin;
  if (span <= 0) return 0;
  const normalized = ((grade - version.scaleMin) / span) * 100;
  return Math.min(100, Math.max(0, roundDecimals(normalized, 2)));
}

function roundDecimals(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return (
    (Math.sign(value) *
      Math.round((Math.abs(value) + Number.EPSILON) * factor)) /
    factor
  );
}

function determineAcademicStatus(input: {
  version: GradingModelVersion;
  estimatedGrade: number | null;
  finalGrade: number | null;
  attendancePct: number | null;
  failedSubjects: number | null;
}): AcademicStatus | null {
  const { version, estimatedGrade, finalGrade, attendancePct, failedSubjects } =
    input;
  if (estimatedGrade === null && finalGrade === null) return null;

  const tooManyFailed =
    version.tracksFailedSubjects &&
    version.maxFailedSubjects !== null &&
    failedSubjects !== null &&
    failedSubjects > version.maxFailedSubjects;
  const lowAttendance =
    version.tracksAttendance &&
    version.minAttendancePct !== null &&
    attendancePct !== null &&
    attendancePct < version.minAttendancePct;

  if (finalGrade !== null) {
    if (finalGrade < version.passingGrade || tooManyFailed) {
      return AcademicStatus.FAILED;
    }
    if (
      (version.riskThreshold !== null && finalGrade < version.riskThreshold) ||
      lowAttendance
    ) {
      return AcademicStatus.AT_RISK;
    }
    return AcademicStatus.PASSED;
  }

  const gradeToCheck = estimatedGrade ?? 0;
  const belowPassing = gradeToCheck < version.passingGrade;
  const belowRiskThreshold =
    version.riskThreshold !== null && gradeToCheck < version.riskThreshold;
  if (belowPassing || belowRiskThreshold || tooManyFailed || lowAttendance) {
    return AcademicStatus.AT_RISK;
  }
  return AcademicStatus.PASSED;
}
