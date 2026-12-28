import { CondonationPlanStatus as Status } from '../../../common/enums/index.js';
import type { CondonationPlan } from '../condonation-plans.types.js';

/**
 * A rejection is between the Secretariat and the operator: until the operator
 * returns the plan, its student still sees it in review and without notes.
 */
export function asSeenByStudent<T extends CondonationPlan>(plan: T): T {
  if (plan.status !== Status.IN_REVIEW && plan.status !== Status.REJECTED) {
    return plan;
  }
  // The count would give away the rejection that the status hides.
  const hidden = plan.status === Status.REJECTED ? 1 : 0;
  return {
    ...plan,
    status: Status.IN_REVIEW,
    reviewNotes: null,
    rejectionCount: plan.rejectionCount - hidden,
  };
}

/** Stored statuses that match the status a student filters by. */
export function statusesSeenByStudent(status: Status): Status[] {
  if (status === Status.REJECTED) return [];
  if (status === Status.IN_REVIEW) return [Status.IN_REVIEW, Status.REJECTED];
  return [status];
}
