import { BeneficiaryStatus } from '../../../common/enums/index.js';

const {
  ACTIVE,
  DEFERRED,
  SUSPENDED,
  BENEFIT_LOST,
  WITHDRAWN,
  GRADUATED,
  CONDONED,
} = BeneficiaryStatus;

/**
 * Transitions of section 5.1. Loss can only follow suspension, so a reversal
 * restores suspension. Reactivation is a separate, audited decision.
 * Requests to retain the same status are rejected.
 */
const ALLOWED_TRANSITIONS: Readonly<
  Record<BeneficiaryStatus, readonly BeneficiaryStatus[]>
> = {
  [ACTIVE]: [DEFERRED, SUSPENDED, GRADUATED, WITHDRAWN],
  [DEFERRED]: [ACTIVE],
  [SUSPENDED]: [ACTIVE, BENEFIT_LOST],
  [BENEFIT_LOST]: [SUSPENDED],
  [WITHDRAWN]: [],
  [GRADUATED]: [CONDONED],
  [CONDONED]: [],
};

/** Whether a beneficiary in `from` may move to `to`. */
export function isAllowedStatusTransition(
  from: BeneficiaryStatus,
  to: BeneficiaryStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}
