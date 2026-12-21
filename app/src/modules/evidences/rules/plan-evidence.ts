import { ConflictException } from '@nestjs/common';
import { CondonationPlanStatus as Status } from '../../../common/enums/index.js';

/**
 * A plan takes evidences while it is drafted, corrected or executed. In
 * review, with its report submitted or once evaluated it is locked (F10).
 */
const EVIDENCE_PLAN_STATUSES: readonly Status[] = [
  Status.DRAFT,
  Status.REJECTED,
  Status.APPROVED,
  Status.IN_PROGRESS,
];

export function planAcceptsEvidence(status: Status): boolean {
  return EVIDENCE_PLAN_STATUSES.includes(status);
}

/** Throws 409 when the plan is locked for new evidences. */
export function assertPlanAcceptsEvidence(status: Status): void {
  if (!planAcceptsEvidence(status)) {
    throw new ConflictException(
      `A condonation plan in ${status} does not accept evidences; only DRAFT, REJECTED, APPROVED and IN_PROGRESS plans do.`,
    );
  }
}
