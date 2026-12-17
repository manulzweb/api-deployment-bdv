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
 * Transitions of section 5.1 of the functional design. Two cases are
 * provisional until the functional decision arrives:
 * - BENEFIT_LOST may be reversed by the Secretariat, but the design does not
 *   say to which status, so no reversal is listed yet. It is not final.
 * - A status absent from its own list, so asking for the current status is
 *   rejected; whether it should be a no-op is pending.
 */
const ALLOWED_TRANSITIONS: Readonly<
  Record<BeneficiaryStatus, readonly BeneficiaryStatus[]>
> = {
  [ACTIVE]: [DEFERRED, SUSPENDED, GRADUATED, WITHDRAWN],
  [DEFERRED]: [ACTIVE],
  [SUSPENDED]: [ACTIVE, BENEFIT_LOST],
  [BENEFIT_LOST]: [],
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
