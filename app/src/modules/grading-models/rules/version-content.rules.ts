import { BadRequestException } from '@nestjs/common';
import {
  AverageType,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  RiskLevel,
  SingleGradeMode,
} from '../../../common/enums/index.js';
import {
  indicatorKey,
  indicators,
} from '../../risk/schemas/risk-policy.schema.js';
import type { VersionContentInput } from '../grading-models.types.js';

/** Cutoffs of a CUTOFFS version (section 4.2 of the functional design). */
const MAX_CUTOFFS = 6;
/** Grades of an AVERAGE version (CHECK of `single_grade_configs`). */
const MIN_AVERAGE_GRADES = 2;
const MAX_AVERAGE_GRADES = 5;
/** Weighted components must add up to exactly this percentage. */
const TOTAL_WEIGHT_PCT = 100;

type Content = Omit<VersionContentInput, 'promotionRules' | 'riskRules'> &
  Partial<Pick<VersionContentInput, 'riskRules'>>;

/** Throws 400 with every problem that prevents storing the version as a DRAFT. */
export function assertValidDraft(
  modelType: GradingModelType,
  content: Content,
): void {
  assertNoIssues(draftIssues(modelType, content));
}

/** Throws 400 with every problem that blocks the publication. */
export function assertPublishable(
  modelType: GradingModelType,
  content: Content,
): void {
  assertNoIssues(publicationIssues(modelType, content));
}

function assertNoIssues(issues: string[]): void {
  if (issues.length > 0) throw new BadRequestException(issues);
}

/** Rounds to hundredths, the precision of every `numeric(5,2)` column. */
const toCents = (value: number): number => Math.round(value * 100);

const inScale = (value: number, { scaleMin, scaleMax }: Content): boolean =>
  value >= scaleMin && value <= scaleMax;

/**
 * True when the components carry weights: weighted cutoffs (M1) or a
 * weighted average. The other kinds must leave `weightPct` empty.
 */
export function usesWeights(content: Content): boolean {
  return (
    content.cutoffConfig?.gradeType === CutoffGradeType.WEIGHTED ||
    content.singleGradeConfig?.averageType === AverageType.WEIGHTED
  );
}

/**
 * Problems that make a version impossible to store, even as a DRAFT: they
 * mirror the CHECK constraints of the migration. Empty when it is coherent.
 */
export function draftIssues(
  modelType: GradingModelType,
  content: Content,
): string[] {
  return [
    ...scaleIssues(content),
    ...optionalRuleIssues(content),
    ...configIssues(modelType, content),
    ...componentIssues(modelType, content),
    ...riskRuleIssues(content),
  ];
}

/**
 * Problems that block the publication of a DRAFT: everything in
 * `draftIssues` plus the completeness rules of HU-BE-03.3.
 */
export function publicationIssues(
  modelType: GradingModelType,
  content: Content,
): string[] {
  const issues = draftIssues(modelType, content);
  if (!usesWeights(content)) return issues;

  const weights = content.components.map(({ weightPct }) => weightPct);
  if (weights.some((weight) => weight === null)) {
    return [...issues, 'Every weighted component needs a weightPct.'];
  }
  const total = weights.reduce<number>(
    (sum, weight) => sum + toCents(weight ?? 0),
    0,
  );
  if (total !== TOTAL_WEIGHT_PCT * 100) {
    return [
      ...issues,
      `The weights must add up to ${TOTAL_WEIGHT_PCT} (they add up to ${total / 100}).`,
    ];
  }
  return issues;
}

function scaleIssues(content: Content): string[] {
  const issues: string[] = [];
  if (content.scaleMin >= content.scaleMax) {
    issues.push('scaleMin must be lower than scaleMax.');
    return issues;
  }
  if (!inScale(content.passingGrade, content)) {
    issues.push('passingGrade must be within the scale.');
  }
  if (
    content.riskThreshold !== null &&
    !inScale(content.riskThreshold, content)
  ) {
    issues.push('riskThreshold must be within the scale.');
  }
  return issues;
}

/** Attendance, English and failed subjects: a value only when tracked. */
function optionalRuleIssues(content: Content): string[] {
  const issues: string[] = [];
  if (content.tracksAttendance !== (content.minAttendancePct !== null)) {
    issues.push(
      'minAttendancePct is required only when tracksAttendance is true.',
    );
  }

  const tracksEnglish = content.englishMode !== EnglishMode.NOT_APPLICABLE;
  if (tracksEnglish !== (content.englishPassingGrade !== null)) {
    issues.push(
      'englishPassingGrade is required only when englishMode applies.',
    );
  }
  if (
    content.englishPassingGrade !== null &&
    !inScale(content.englishPassingGrade, content)
  ) {
    issues.push('englishPassingGrade must be within the scale.');
  }

  if (content.tracksFailedSubjects !== (content.maxFailedSubjects !== null)) {
    issues.push(
      'maxFailedSubjects is required only when tracksFailedSubjects is true.',
    );
  }
  return issues;
}

/** The risk engine skips what it does not know, so reject it here. */
function riskRuleIssues({ riskRules = [] }: Content): string[] {
  return riskRules.flatMap(({ dimension, indicator, level }) => {
    const known: readonly string[] = indicators[dimension];
    const issues: string[] = [];
    if (!known.includes(indicatorKey(indicator)))
      issues.push(
        `Unknown risk indicator "${indicator}" for ${dimension}. Allowed: ${known.join(', ')}.`,
      );
    if (level === RiskLevel.NO_DATA)
      issues.push('A risk rule cannot assign the level NO_DATA.');
    return issues;
  });
}

function configIssues(modelType: GradingModelType, content: Content): string[] {
  switch (modelType) {
    case GradingModelType.CUTOFFS:
      return cutoffConfigIssues(content);
    case GradingModelType.SINGLE_GRADE:
      return singleGradeConfigIssues(content);
  }
}

function cutoffConfigIssues({
  cutoffConfig,
  singleGradeConfig,
}: Content): string[] {
  if (!cutoffConfig) return ['A CUTOFFS model needs cutoffConfig.'];
  if (singleGradeConfig)
    return ['A CUTOFFS model cannot have singleGradeConfig.'];

  const isProgress = cutoffConfig.gradeType === CutoffGradeType.PROGRESS;
  if (isProgress !== (cutoffConfig.projectProgress !== null)) {
    return ['projectProgress is required only when gradeType is PROGRESS.'];
  }
  return [];
}

function singleGradeConfigIssues(content: Content): string[] {
  const { cutoffConfig, singleGradeConfig, components } = content;
  if (!singleGradeConfig)
    return ['A SINGLE_GRADE model needs singleGradeConfig.'];
  if (cutoffConfig) return ['A SINGLE_GRADE model cannot have cutoffConfig.'];

  if (singleGradeConfig.mode === SingleGradeMode.DIRECT) {
    const issues: string[] = [];
    if (singleGradeConfig.averageType !== null) {
      issues.push('averageType applies only to the AVERAGE mode.');
    }
    if (components.length !== 1)
      issues.push('The DIRECT mode has exactly one grade.');
    return issues;
  }

  const issues: string[] = [];
  if (singleGradeConfig.averageType === null) {
    issues.push('The AVERAGE mode needs averageType.');
  }
  if (
    components.length < MIN_AVERAGE_GRADES ||
    components.length > MAX_AVERAGE_GRADES
  ) {
    issues.push(
      `The AVERAGE mode needs ${MIN_AVERAGE_GRADES} to ${MAX_AVERAGE_GRADES} grades.`,
    );
  }
  return issues;
}

function componentIssues(
  modelType: GradingModelType,
  content: Content,
): string[] {
  const { components } = content;
  const issues: string[] = [];
  if (components.length < 1)
    issues.push('A version needs at least one component.');
  if (
    modelType === GradingModelType.CUTOFFS &&
    components.length > MAX_CUTOFFS
  ) {
    issues.push(`A CUTOFFS version has 1 to ${MAX_CUTOFFS} cutoffs.`);
  }

  const sequential = components.every(
    ({ position }, index) => position === index + 1,
  );
  if (!sequential)
    issues.push('Component positions must be 1, 2, 3… without gaps.');

  const names = new Set(components.map(({ name }) => name.toLowerCase()));
  if (names.size !== components.length)
    issues.push('Component names must be unique.');

  const hasWeights = components.some(({ weightPct }) => weightPct !== null);
  if (hasWeights && !usesWeights(content)) {
    issues.push('Only weighted cutoffs or a weighted average take weightPct.');
  }
  return issues;
}
