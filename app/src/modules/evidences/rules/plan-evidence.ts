import { ConflictException } from '@nestjs/common';
import { CondonationPlanStatus as Status } from '../../../common/enums/index.js';

/**
 * A plan takes evidences while it is drafted, corrected or executed. In
 * review, with its report submitted or once evaluated it is locked (F10).
 */
const EVIDENCE_PLAN_STATUSES: readonly Status[] = [
  Status.DRAFT,
  Status.REJECTED,
  Status.RETURNED,
  Status.CORRECTED,
  Status.APPROVED,
  Status.IN_PROGRESS,
];

/** While the operator holds a rejected plan, its student cannot add files. */
const OPERATOR_TURN: readonly Status[] = [Status.REJECTED, Status.CORRECTED];

export function planAcceptsEvidence(
  status: Status,
  byStudent = false,
): boolean {
  if (byStudent && OPERATOR_TURN.includes(status)) return false;
  return EVIDENCE_PLAN_STATUSES.includes(status);
}

/** Throws 409 when the plan is locked for new evidences. */
export function assertPlanAcceptsEvidence(
  status: Status,
  byStudent = false,
): void {
  if (planAcceptsEvidence(status, byStudent)) return;
  // The status is left out for a student, who must not learn of a rejection.
  if (byStudent) {
    throw new ConflictException(
      'The condonation plan does not accept evidences now.',
    );
  }
  throw new ConflictException(
    `A condonation plan in ${status} does not accept evidences; only DRAFT, REJECTED, RETURNED, CORRECTED, APPROVED and IN_PROGRESS plans do.`,
  );
}
