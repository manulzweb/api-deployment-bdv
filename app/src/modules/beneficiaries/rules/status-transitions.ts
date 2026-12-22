import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
} from '../../../common/enums/index.js';

const { ACTIVE, SUSPENDED, WITHDRAWN, GRADUATED } = BeneficiaryStatus;
const {
  SUSPENSION,
  DEFERRAL,
  WITHDRAWAL,
  BENEFIT_LOSS,
  GRADUATION,
  CONDONATION,
} = BeneficiaryStatusCause;

/** A status together with what led to it (`null` only for ACTIVE). */
export interface StatusState {
  status: BeneficiaryStatus;
  cause: BeneficiaryStatusCause | null;
}

/** The causes each status admits; ACTIVE has none. */
const CAUSES_BY_STATUS: Readonly<
  Record<BeneficiaryStatus, readonly BeneficiaryStatusCause[]>
> = {
  [ACTIVE]: [],
  [SUSPENDED]: [SUSPENSION, DEFERRAL],
  [WITHDRAWN]: [WITHDRAWAL, BENEFIT_LOSS],
  [GRADUATED]: [GRADUATION, CONDONATION],
};

/**
 * Status changes of section 5.1, by status. The cause narrows them further in
 * {@link isAllowedStatusTransition}. Requests to keep the same status are
 * rejected.
 */
const ALLOWED_TRANSITIONS: Readonly<
  Record<BeneficiaryStatus, readonly BeneficiaryStatus[]>
> = {
  [ACTIVE]: [SUSPENDED, WITHDRAWN, GRADUATED],
  [SUSPENDED]: [ACTIVE, WITHDRAWN],
  // Only the reversal of a benefit loss; a voluntary withdrawal is final.
  [WITHDRAWN]: [SUSPENDED],
  // Condonation closes the plan and keeps the status (cause CONDONATION).
  [GRADUATED]: [],
};

/** Whether `cause` is a valid cause of `status` (ACTIVE requires none). */
export function isCauseOf(
  status: BeneficiaryStatus,
  cause: BeneficiaryStatusCause | null,
): boolean {
  if (cause === null) return status === ACTIVE;
  return CAUSES_BY_STATUS[status].includes(cause);
}

/**
 * The Secretariat undoing a benefit loss: it restores the suspension that the
 * loss followed. It is the only way out of WITHDRAWN.
 */
export function isBenefitLossReversal(
  from: StatusState,
  to: StatusState,
): boolean {
  return (
    from.status === WITHDRAWN &&
    from.cause === BENEFIT_LOSS &&
    to.status === SUSPENDED &&
    to.cause === SUSPENSION
  );
}

/** Whether a beneficiary in `from` may move to `to`. */
export function isAllowedStatusTransition(
  from: StatusState,
  to: StatusState,
): boolean {
  if (!isCauseOf(to.status, to.cause)) return false;
  if (!ALLOWED_TRANSITIONS[from.status].includes(to.status)) return false;
  // Set only by the closure of the condonation plan, never by a request.
  if (to.cause === CONDONATION) return false;
  // As before the merge of statuses: a loss can only follow a suspension.
  if (to.cause === BENEFIT_LOSS)
    return from.status === SUSPENDED && from.cause === SUSPENSION;
  if (from.status === WITHDRAWN) return isBenefitLossReversal(from, to);
  return true;
}
