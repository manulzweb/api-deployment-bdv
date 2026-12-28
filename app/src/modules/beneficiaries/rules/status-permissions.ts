import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
  Role,
} from '../../../common/enums/index.js';
import type { Beneficiary } from '../beneficiaries.types.js';
import {
  isAllowedStatusTransition,
  isBenefitLossReversal,
  type StatusState,
} from './status-transitions.js';

/** The Secretariat roles that may reverse a benefit loss. */
const LOSS_REVERSAL_ROLES: readonly Role[] = [Role.ADMIN, Role.SUPERVISOR];

export function statusStateOf(beneficiary: Beneficiary): StatusState {
  return { status: beneficiary.status, cause: beneficiary.statusCause };
}

/** The role must be allowed to ask for the change, and the change be valid. */
export function assertStatusTransition(
  from: StatusState,
  to: StatusState,
  { role, viaPromotion = false }: { role: Role; viaPromotion?: boolean },
): void {
  if (!mayRequestStatusChange(from, to, role, viaPromotion))
    throw new ForbiddenException(
      'This role cannot perform the requested status change.',
    );
  if (!isAllowedStatusTransition(from, to)) {
    throw new ConflictException(
      `A beneficiary cannot change from ${describeStatus(from)} to ${describeStatus(to)}.`,
    );
  }
}

/**
 * Supervisors only reverse a benefit loss, and only the Secretariat (ADMIN
 * or SUPERVISOR) may reverse it. A benefit loss and a graduation outside the
 * promotion are Secretariat decisions too: an IES operator cannot make them
 * (F-BEN-011).
 */
function mayRequestStatusChange(
  from: StatusState,
  to: StatusState,
  role: Role,
  viaPromotion: boolean,
): boolean {
  if (isBenefitLossReversal(from, to))
    return LOSS_REVERSAL_ROLES.includes(role);
  if (role === Role.SUPERVISOR) return false;
  if (role === Role.ADMIN || viaPromotion) return true;
  return (
    to.cause !== BeneficiaryStatusCause.BENEFIT_LOSS &&
    to.status !== BeneficiaryStatus.GRADUATED
  );
}

function describeStatus({ status, cause }: StatusState): string {
  return cause ? `${status} (${cause})` : status;
}
