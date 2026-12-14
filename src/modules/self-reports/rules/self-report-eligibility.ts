import { BeneficiaryStatus } from '../../../common/enums/index.js';

/**
 * PROVISIONAL, pending a functional decision: the design does not say which
 * statuses may submit. Only ACTIVE beneficiaries do until it is decided.
 */
const ELIGIBLE_STATUSES: ReadonlySet<BeneficiaryStatus> = new Set([
  BeneficiaryStatus.ACTIVE,
]);

/** Whether a beneficiary in `status` may submit a self-report. */
export function isEligibleToSubmit(status: BeneficiaryStatus): boolean {
  return ELIGIBLE_STATUSES.has(status);
}
