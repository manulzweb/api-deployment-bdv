import { ConflictException } from '@nestjs/common';
import {
  PromotionExceptionStatus,
  PromotionResult,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { PromotionCandidateData } from '../dao/promotion-evaluation.dao.js';
import type { PromotionDecisionEntryDto } from '../dto/promotion-input.dto.js';
import { DuplicatePromotionError } from '../promotions.errors.js';
import type { PromotionEvaluationItem } from '../promotions.types.js';
import {
  evaluationIsOutdated,
  resolvePromotionOutcome,
  toPromotionMetrics,
} from './promotion-evaluator.rules.js';

/** One student of an execution, with the decision taken for them, if any. */
export interface PromotionRequest {
  candidate: PromotionCandidateData;
  decision: PromotionDecisionEntryDto | null;
  notes: string | null;
  selfReportSubmitted: boolean;
}

export interface PromotionSelection {
  ready: PromotionRequest[];
  alreadyPromoted: number;
  /** Left out because their tracking record of the period is not CLOSED. */
  pendingTracking: number;
  /** Left out until someone approves or rejects their exception. */
  pendingException: number;
}

/**
 * Chooses who can be promoted and rejects the whole execution when a student
 * cannot be resolved, so a conflict shows up before anything is written.
 */
export function selectPromotable(params: {
  requests: readonly PromotionRequest[];
  /** Students named one by one: leaving them out is an error, not a skip. */
  requested: ReadonlySet<string>;
  evaluations: ReadonlyMap<string, PromotionEvaluationItem>;
  period: { id: string; code: string };
}): PromotionSelection {
  const { requests, requested, evaluations, period } = params;
  const ready: PromotionRequest[] = [];
  let alreadyPromoted = 0;
  let pendingTracking = 0;
  let pendingException = 0;

  for (const request of requests) {
    const { candidate } = request;
    const isRequested = requested.has(candidate.beneficiaryId);
    const evaluation = evaluations.get(candidate.beneficiaryId);
    if (candidate.promotionResult) {
      assertCanSkip(request, candidate.promotionResult, requested, period.id);
      alreadyPromoted += 1;
    } else if (isWaitingForTracking(request, evaluation)) {
      if (isRequested) throw pendingTrackingError(candidate);
      pendingTracking += 1;
    } else if (isWaitingForException(request, evaluation)) {
      if (isRequested) throw pendingExceptionError(candidate);
      pendingException += 1;
    } else {
      if (!evaluation) throw notEvaluatedError(candidate, period.code);
      if (candidate.currentSemester !== evaluation.evaluation.currentSemester) {
        throw outdatedSemesterError(candidate, period.code);
      }
      if (
        candidate.programDurationSemesters !==
        evaluation.evaluation.programDurationSemesters
      ) {
        throw outdatedProgramError(candidate, period.code);
      }
      assertStillEvaluated(candidate, evaluation, period.code);
      resolvePromotionOutcome({
        evaluation: evaluation.evaluation,
        exception: evaluation.exceptionRequest,
        explicitDecision: request.decision?.decision ?? null,
      });
      ready.push({
        ...request,
        selfReportSubmitted: evaluation.selfReportSubmitted,
      });
    }
  }
  return { ready, alreadyPromoted, pendingTracking, pendingException };
}

/**
 * A student already promoted is skipped, so a run that stopped halfway can be
 * repeated. It is an error when they are the one student asked for, or when the
 * decision sent says something else than what was saved.
 */
export function assertCanSkip(
  { candidate, decision }: PromotionRequest,
  saved: PromotionResult,
  requested: ReadonlySet<string>,
  periodId: string,
): void {
  const promoted = saved !== PromotionResult.NOT_PROMOTED;
  const contradicted =
    decision !== null && (decision.decision === 'PROMOTE') !== promoted;
  if (requested.has(candidate.beneficiaryId) || contradicted) {
    throw alreadyPromotedError(candidate, periodId);
  }
}

function alreadyPromotedError(
  { beneficiaryId }: PromotionCandidateData,
  periodId: string,
): ConflictException {
  return new ConflictException(
    new DuplicatePromotionError(beneficiaryId, periodId).message,
  );
}

export function notEvaluatedError(
  { beneficiaryName }: PromotionCandidateData,
  periodCode: string,
): ConflictException {
  return new ConflictException(
    `Beneficiary "${beneficiaryName}" has not been evaluated for period "${periodCode}" yet.`,
  );
}

/** The semester changed after the evaluation, so its result no longer holds. */
export function outdatedSemesterError(
  { beneficiaryName }: PromotionCandidateData,
  periodCode: string,
): ConflictException {
  return new ConflictException(
    `The semester of beneficiary "${beneficiaryName}" changed after the evaluation of period "${periodCode}"; evaluate again before promoting.`,
  );
}

/** The program changed after the evaluation, and with it who graduates. */
export function outdatedProgramError(
  { beneficiaryName }: PromotionCandidateData,
  periodCode: string,
): ConflictException {
  return new ConflictException(
    `The program of beneficiary "${beneficiaryName}" changed after the evaluation of period "${periodCode}"; evaluate again before promoting.`,
  );
}

/** The student is no longer ACTIVE, as every evaluated one was. */
export function outdatedStatusError(
  { beneficiaryName }: PromotionCandidateData,
  periodCode: string,
): ConflictException {
  return new ConflictException(
    `The status of beneficiary "${beneficiaryName}" changed after the evaluation of period "${periodCode}"; evaluate again before promoting.`,
  );
}

/** The sheet changed after the evaluation (409), whoever changed it. */
export function assertStillEvaluated(
  { beneficiaryName, tracking }: PromotionCandidateData,
  {
    evaluation,
    selfReportSubmitted,
  }: Pick<PromotionEvaluationItem, 'evaluation' | 'selfReportSubmitted'>,
  periodCode: string,
): void {
  const metrics = toPromotionMetrics(tracking, selfReportSubmitted);
  if (!evaluationIsOutdated(evaluation, metrics)) return;
  throw new ConflictException(
    `The tracking record of beneficiary "${beneficiaryName}" changed after the evaluation of period "${periodCode}"; evaluate again before promoting.`,
  );
}

function pendingTrackingError({
  beneficiaryName,
}: PromotionCandidateData): ConflictException {
  return new ConflictException(
    `The tracking record of beneficiary "${beneficiaryName}" is not CLOSED; close it or send an explicit decision.`,
  );
}

export function pendingExceptionError({
  beneficiaryName,
}: PromotionCandidateData): ConflictException {
  return new ConflictException(
    `The promotion exception of beneficiary "${beneficiaryName}" is pending; resolve it or send an explicit decision.`,
  );
}

/** Promoting now would record them as held back before anyone answers. */
export function isWaitingForException(
  { decision }: PromotionRequest,
  evaluation: Pick<PromotionEvaluationItem, 'exceptionRequest'> | undefined,
): boolean {
  return (
    decision === null &&
    evaluation?.exceptionRequest?.status === PromotionExceptionStatus.PENDING
  );
}

/** An explicit decision or an approved exception replaces the closed record. */
function isWaitingForTracking(
  { candidate, decision }: PromotionRequest,
  evaluation: PromotionEvaluationItem | undefined,
): boolean {
  return (
    candidate.tracking?.status !== TrackingRecordStatus.CLOSED &&
    decision === null &&
    evaluation?.exceptionRequest?.status !== PromotionExceptionStatus.APPROVED
  );
}
