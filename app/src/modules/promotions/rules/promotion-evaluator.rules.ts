import { ConflictException } from '@nestjs/common';
import {
  AcademicStatus,
  PeriodStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  RuleOperator,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { PromotionRule } from '../../grading-models/grading-models.types.js';
import type {
  EvaluatedPromotionRule,
  PromotionEvaluation,
  PromotionException,
  PromotionRuleSource,
} from '../promotions.types.js';

export type CanonicalPromotionIndicator =
  | 'finalGrade'
  | 'normalizedGrade'
  | 'failedSubjects'
  | 'attendancePct'
  | 'englishPassed'
  | 'selfReportSubmitted';

const INDICATOR_ALIASES: Record<string, CanonicalPromotionIndicator> = {
  final_grade: 'finalGrade',
  normalized_grade: 'normalizedGrade',
  failed_subjects: 'failedSubjects',
  attendance_pct: 'attendancePct',
  english_passed: 'englishPassed',
  self_report_submitted: 'selfReportSubmitted',
};

export interface PromotionRuleMetrics {
  trackingStatus: TrackingRecordStatus | null;
  finalGrade: number | null;
  normalizedGrade: number | null;
  academicStatus: AcademicStatus | null;
  failedSubjects: number | null;
  attendancePct: number | null;
  englishPassed: boolean | null;
  selfReportSubmitted: boolean;
}

export interface EvaluatedPromotionDecision {
  computedClassification: PromotionClassification;
  evaluatedRules: EvaluatedPromotionRule[];
}

export interface ResolvedPromotionOutcome {
  result: PromotionResult;
  previousSemester: number;
  newSemester: number;
  graduated: boolean;
  approvedById: string | null;
}

/** Normalizes legacy snake_case and camelCase promotion rule indicator keys. */
export function normalizePromotionIndicator(
  rawIndicator: string,
): CanonicalPromotionIndicator | null {
  const key = rawIndicator
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase();
  return INDICATOR_ALIASES[key] ?? null;
}

/** Compares a decimal-compatible value against an expected threshold using `Prisma.Decimal`. */
export function compareDecimalRule(
  actual: number | boolean | null,
  operator: RuleOperator,
  expected: number,
): boolean {
  if (actual === null) return false;
  const numericActual = typeof actual === 'boolean' ? (actual ? 1 : 0) : actual;
  if (!Number.isFinite(numericActual) || !Number.isFinite(expected)) {
    return false;
  }

  const comparison = new Prisma.Decimal(numericActual).comparedTo(
    new Prisma.Decimal(expected),
  );

  switch (operator) {
    case RuleOperator.LT:
      return comparison < 0;
    case RuleOperator.LTE:
      return comparison <= 0;
    case RuleOperator.GT:
      return comparison > 0;
    case RuleOperator.GTE:
      return comparison >= 0;
    case RuleOperator.EQ:
      return comparison === 0;
    case RuleOperator.NEQ:
      return comparison !== 0;
  }
}

function resolveMetricValue(
  indicator: string,
  metrics: PromotionRuleMetrics,
): { canonical: string; value: number | boolean | null; supported: boolean } {
  const canonical = normalizePromotionIndicator(indicator);
  if (!canonical) {
    return { canonical: indicator, value: null, supported: false };
  }

  switch (canonical) {
    case 'finalGrade':
      return { canonical, value: metrics.finalGrade, supported: true };
    case 'normalizedGrade':
      return { canonical, value: metrics.normalizedGrade, supported: true };
    case 'failedSubjects':
      return { canonical, value: metrics.failedSubjects, supported: true };
    case 'attendancePct':
      return { canonical, value: metrics.attendancePct, supported: true };
    case 'englishPassed':
      return { canonical, value: metrics.englishPassed, supported: true };
    case 'selfReportSubmitted':
      return { canonical, value: metrics.selfReportSubmitted, supported: true };
  }
}

function evaluateSingleRule(
  rule: PromotionRule,
  metrics: PromotionRuleMetrics,
  source: Exclude<PromotionRuleSource, 'FALLBACK' | 'TRACKING_CLOSURE'>,
): EvaluatedPromotionRule {
  const resolved = resolveMetricValue(rule.indicator, metrics);
  if (!resolved.supported) {
    return {
      ruleId: rule.id,
      indicator: resolved.canonical,
      operator: rule.operator,
      expectedValue: rule.value,
      actualValue: null,
      blocking: rule.blocking,
      passed: false,
      source,
      message: `Unsupported promotion indicator "${rule.indicator}".`,
    };
  }

  const passed = compareDecimalRule(resolved.value, rule.operator, rule.value);
  return {
    ruleId: rule.id,
    indicator: resolved.canonical,
    operator: rule.operator,
    expectedValue: rule.value,
    actualValue: resolved.value,
    blocking: rule.blocking,
    passed,
    source,
    ...(resolved.value === null && {
      message: `Metric "${resolved.canonical}" is missing for evaluation.`,
    }),
  };
}

/** Why a FAILED or missing academic status keeps a student from promotion. */
function rejectedStatusRule(
  status: AcademicStatus | null,
): EvaluatedPromotionDecision['evaluatedRules'][number] {
  return {
    ruleId: null,
    indicator: 'academicStatus',
    operator: RuleOperator.EQ,
    expectedValue: AcademicStatus.PASSED,
    actualValue: status,
    blocking: true,
    passed: false,
    source: 'FALLBACK',
    message:
      status === AcademicStatus.FAILED
        ? 'Academic status is FAILED.'
        : 'Academic status is missing.',
  };
}

function evaluateStatusFallback(
  metrics: PromotionRuleMetrics,
): EvaluatedPromotionDecision {
  const status = metrics.academicStatus;
  if (status === AcademicStatus.PASSED) {
    return {
      computedClassification: PromotionClassification.ELIGIBLE,
      evaluatedRules: [
        {
          ruleId: null,
          indicator: 'academicStatus',
          operator: RuleOperator.EQ,
          expectedValue: AcademicStatus.PASSED,
          actualValue: status,
          blocking: true,
          passed: true,
          source: 'FALLBACK',
        },
      ],
    };
  }

  if (status === AcademicStatus.AT_RISK) {
    return {
      computedClassification: PromotionClassification.REQUIRES_DECISION,
      evaluatedRules: [
        {
          ruleId: null,
          indicator: 'academicStatus',
          operator: RuleOperator.EQ,
          expectedValue: AcademicStatus.PASSED,
          actualValue: status,
          blocking: false,
          passed: false,
          source: 'FALLBACK',
          message:
            'Academic status is AT_RISK with no explicit promotion rules configured.',
        },
      ],
    };
  }

  return {
    computedClassification: PromotionClassification.NOT_ELIGIBLE,
    evaluatedRules: [rejectedStatusRule(status)],
  };
}

/**
 * Evaluates promotion eligibility (F6 #1) in deterministic order:
 * 1) Tracking record must be CLOSED.
 * 2) Grading model promotion rules take precedence over global rules.
 * 3) If neither rule set exists, fall back to tracking `academicStatus`.
 */
export function evaluatePromotionRules(params: {
  metrics: PromotionRuleMetrics;
  modelRules: PromotionRule[];
  globalRules: PromotionRule[];
}): EvaluatedPromotionDecision {
  const { metrics, modelRules, globalRules } = params;

  if (metrics.trackingStatus !== TrackingRecordStatus.CLOSED) {
    return {
      computedClassification: PromotionClassification.NOT_ELIGIBLE,
      evaluatedRules: [
        {
          ruleId: null,
          indicator: 'trackingStatus',
          operator: RuleOperator.EQ,
          expectedValue: TrackingRecordStatus.CLOSED,
          actualValue: metrics.trackingStatus,
          blocking: true,
          passed: false,
          source: 'TRACKING_CLOSURE',
          message:
            metrics.trackingStatus === null
              ? 'No tracking record exists for this period.'
              : `Tracking record is ${metrics.trackingStatus} instead of CLOSED.`,
        },
      ],
    };
  }

  const useModel = modelRules.length > 0;
  const activeRules = useModel ? modelRules : globalRules;
  if (activeRules.length === 0) {
    return evaluateStatusFallback(metrics);
  }

  const source: 'MODEL' | 'GLOBAL' = useModel ? 'MODEL' : 'GLOBAL';
  const evaluated = activeRules.map((rule) =>
    evaluateSingleRule(rule, metrics, source),
  );

  // Whatever the configured rules look at, a failed period never promotes.
  if (metrics.academicStatus === AcademicStatus.FAILED) {
    return {
      computedClassification: PromotionClassification.NOT_ELIGIBLE,
      evaluatedRules: [
        ...evaluated,
        rejectedStatusRule(metrics.academicStatus),
      ],
    };
  }

  const hasBlockingFailure = evaluated.some(
    (item) => item.blocking && !item.passed,
  );
  if (hasBlockingFailure) {
    return {
      computedClassification: PromotionClassification.NOT_ELIGIBLE,
      evaluatedRules: evaluated,
    };
  }

  const hasInformativeFailure = evaluated.some(
    (item) => !item.blocking && !item.passed,
  );
  if (
    hasInformativeFailure ||
    metrics.academicStatus === AcademicStatus.AT_RISK
  ) {
    return {
      computedClassification: PromotionClassification.REQUIRES_DECISION,
      evaluatedRules: evaluated,
    };
  }

  return {
    computedClassification: PromotionClassification.ELIGIBLE,
    evaluatedRules: evaluated,
  };
}

/** What the rules look at, read from the sheet of the student. */
export function toPromotionMetrics(
  tracking:
    | (Omit<PromotionRuleMetrics, 'trackingStatus' | 'selfReportSubmitted'> & {
        status: TrackingRecordStatus;
      })
    | null,
  selfReportSubmitted: boolean,
): PromotionRuleMetrics {
  return {
    trackingStatus: tracking?.status ?? null,
    finalGrade: tracking?.finalGrade ?? null,
    normalizedGrade: tracking?.normalizedGrade ?? null,
    academicStatus: tracking?.academicStatus ?? null,
    failedSubjects: tracking?.failedSubjects ?? null,
    attendancePct: tracking?.attendancePct ?? null,
    englishPassed: tracking?.englishPassed ?? null,
    selfReportSubmitted,
  };
}

/**
 * Whether the data behind an evaluation changed since it was made: applying
 * the same rules to the current sheet no longer gives what was stored.
 */
export function evaluationIsOutdated(
  { computedClassification, evaluatedRules }: PromotionEvaluation,
  metrics: PromotionRuleMetrics,
): boolean {
  const rulesFrom = (source: PromotionRuleSource): PromotionRule[] =>
    evaluatedRules
      .filter((rule) => rule.source === source)
      .map((rule) => ({
        id: rule.ruleId ?? '',
        indicator: rule.indicator,
        operator: rule.operator as RuleOperator,
        value: Number(rule.expectedValue),
        blocking: rule.blocking,
      }));
  const current = evaluatePromotionRules({
    metrics,
    modelRules: rulesFrom('MODEL'),
    globalRules: rulesFrom('GLOBAL'),
  });
  const inputs = (rules: EvaluatedPromotionRule[]) =>
    JSON.stringify(
      rules.map((rule) => [rule.source, rule.indicator, rule.actualValue]),
    );
  return (
    current.computedClassification !== computedClassification ||
    inputs(current.evaluatedRules) !== inputs(evaluatedRules)
  );
}

/** Verifies the period (or the IES within it) is closed before evaluating/promoting. */
export function assertPeriodClosedForPromotion(params: {
  periodCode: string;
  periodStatus: PeriodStatus;
  iesClosed: boolean;
}): void {
  if (params.periodStatus === PeriodStatus.CLOSED || params.iesClosed) {
    return;
  }
  throw new ConflictException(
    `Academic period "${params.periodCode}" must be CLOSED for the IES before running promotion.`,
  );
}

/** Verifies a promotion evaluation can still be manually adjusted before execution. */
export function assertCanManuallyAdjust(params: {
  alreadyPromoted: boolean;
  reason: string;
}): void {
  if (params.alreadyPromoted) {
    throw new ConflictException(
      'Cannot adjust classification because promotion has already been executed for this beneficiary and period.',
    );
  }
  if (params.reason.trim().length === 0) {
    throw new ConflictException(
      'A non-empty reason is required to adjust a promotion classification.',
    );
  }
}

/** Verifies an exception request can be filed for an unevaluated/non-eligible beneficiary. */
export function assertCanRequestException(params: {
  evaluation: PromotionEvaluation;
  alreadyPromoted: boolean;
  existingException: PromotionException | null;
}): void {
  if (params.alreadyPromoted) {
    throw new ConflictException(
      'Cannot request an exception because promotion has already been executed.',
    );
  }
  if (
    params.evaluation.computedClassification !==
      PromotionClassification.NOT_ELIGIBLE &&
    params.evaluation.effectiveClassification ===
      PromotionClassification.ELIGIBLE
  ) {
    throw new ConflictException(
      'Beneficiary is already classified as ELIGIBLE and does not need a promotion exception.',
    );
  }
  if (params.existingException) {
    throw new ConflictException(
      `An exception request (${params.existingException.status}) already exists for this beneficiary and period.`,
    );
  }
}

/** Verifies a pending exception can be approved or rejected before execution. */
export function assertCanReviewException(params: {
  exception: PromotionException;
  alreadyPromoted: boolean;
  targetStatus:
    PromotionExceptionStatus.APPROVED | PromotionExceptionStatus.REJECTED;
  reviewComment?: string | null;
}): void {
  if (params.alreadyPromoted) {
    throw new ConflictException(
      'Cannot review this exception because promotion has already been executed.',
    );
  }
  if (params.exception.status !== PromotionExceptionStatus.PENDING) {
    throw new ConflictException(
      `Only PENDING exception requests can be reviewed; current status is ${params.exception.status}.`,
    );
  }
  if (
    params.targetStatus === PromotionExceptionStatus.REJECTED &&
    (!params.reviewComment || params.reviewComment.trim().length === 0)
  ) {
    throw new ConflictException(
      'Rejecting a promotion exception request requires a reason.',
    );
  }
}

type PromotionDecision = 'PROMOTE' | 'NOT_PROMOTE' | null;

type ReviewedException = Pick<PromotionException, 'status' | 'reviewedById'>;

/**
 * Resolves the exact promotion result, semester change, and graduation state
 * for either an explicit individual decision or automatic bulk execution.
 */
export function resolvePromotionOutcome(params: {
  evaluation: PromotionEvaluation;
  exception: ReviewedException | null;
  explicitDecision?: PromotionDecision;
}): ResolvedPromotionOutcome {
  const { evaluation, exception, explicitDecision = null } = params;
  const approved =
    exception?.status === PromotionExceptionStatus.APPROVED ? exception : null;
  assertAdjustmentStillValid(evaluation, approved, explicitDecision);

  const result = approved
    ? resolveWithException(explicitDecision)
    : resolveWithoutException(evaluation, explicitDecision);
  const promoted = result !== PromotionResult.NOT_PROMOTED;
  const previousSemester = evaluation.currentSemester;
  const graduated =
    promoted && previousSemester >= evaluation.programDurationSemesters;

  return {
    result,
    previousSemester,
    newSemester:
      promoted && !graduated ? previousSemester + 1 : previousSemester,
    graduated,
    approvedById: promoted ? (approved?.reviewedById ?? null) : null,
  };
}

/** A new evaluation may invalidate a prior manual adjustment. */
function assertAdjustmentStillValid(
  evaluation: PromotionEvaluation,
  approved: ReviewedException | null,
  decision: PromotionDecision,
): void {
  const { NOT_ELIGIBLE } = PromotionClassification;
  if (
    evaluation.computedClassification === NOT_ELIGIBLE &&
    evaluation.effectiveClassification !== NOT_ELIGIBLE &&
    !approved &&
    decision !== 'NOT_PROMOTE'
  ) {
    throw new ConflictException('Promotion requires an approved exception.');
  }
}

function resolveWithException(decision: PromotionDecision): PromotionResult {
  return decision === 'NOT_PROMOTE'
    ? PromotionResult.NOT_PROMOTED
    : PromotionResult.EXCEPTION_APPROVED;
}

/**
 * Without a decision (F6 #1 & #2) only ELIGIBLE advances and NOT_ELIGIBLE
 * stays; REQUIRES_DECISION needs a person to decide.
 */
function resolveWithoutException(
  { id, effectiveClassification }: PromotionEvaluation,
  decision: PromotionDecision,
): PromotionResult {
  const notEligible =
    effectiveClassification === PromotionClassification.NOT_ELIGIBLE;
  if (decision === 'NOT_PROMOTE') return PromotionResult.NOT_PROMOTED;
  if (decision === 'PROMOTE') {
    if (notEligible) {
      throw new ConflictException(
        'A NOT_ELIGIBLE beneficiary requires an APPROVED exception or manual classification adjustment before promotion.',
      );
    }
    return PromotionResult.PROMOTED;
  }
  if (notEligible) return PromotionResult.NOT_PROMOTED;
  if (effectiveClassification === PromotionClassification.ELIGIBLE) {
    return PromotionResult.PROMOTED;
  }
  throw new ConflictException(
    `Beneficiary evaluation "${id}" is classified as REQUIRES_DECISION and needs an explicit individual decision or manual adjustment before bulk promotion.`,
  );
}
