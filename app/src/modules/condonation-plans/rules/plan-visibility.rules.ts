import { CondonationPlanStatus as Status } from '../../../common/enums/index.js';
import type {
  CondonationPlan,
  CondonationPlanDetail,
  PlanContent,
  PlanVersion,
} from '../condonation-plans.types.js';

/** The student takes part in these: the operator told it about the rejection. */
const KNOWN_REJECTION: readonly Status[] = [Status.RETURNED, Status.CORRECTED];

/** The student reads both as IN_REVIEW. */
const SEEN_IN_REVIEW: readonly Status[] = [Status.IN_REVIEW, Status.REJECTED];

/** Whether the student gets the version sent to review instead of the plan. */
export function isSeenInReview(status: Status): boolean {
  return SEEN_IN_REVIEW.includes(status);
}

/**
 * A rejection is between the Secretariat and the operator: until the operator
 * returns the plan, its student still sees it in review, without notes and as
 * it was `submitted`, not with the corrections the operator is writing.
 *
 * The operator may also correct a rejected plan and send it again without ever
 * returning it, so outside RETURNED and CORRECTED neither the count nor the
 * version number, which grows with each rejection, are shown.
 */
export function asSeenByStudent<T extends CondonationPlan>(
  plan: T,
  submitted?: PlanVersion,
): T {
  if (KNOWN_REJECTION.includes(plan.status)) return plan;
  const seen = { ...plan, version: 1, rejectionCount: 0 };
  if (!isSeenInReview(plan.status)) return seen;

  return {
    ...seen,
    ...(submitted?.content && fieldsOf(submitted.content)),
    status: Status.IN_REVIEW,
    reviewNotes: null,
    updatedAt: submitted?.submittedAt ?? plan.updatedAt,
  };
}

/** The content without its activities, which only the detail has. */
function fieldsOf(content: PlanContent): Omit<PlanContent, 'activities'> {
  return {
    periodId: content.periodId,
    modality: content.modality,
    year: content.year,
    observations: content.observations,
    durationValue: content.durationValue,
    durationUnit: content.durationUnit,
    intensityHours: content.intensityHours,
    startDate: content.startDate,
    endDate: content.endDate,
  };
}

/** The same for the detail, with the activities that were submitted. */
export function detailAsSeenByStudent(
  plan: CondonationPlanDetail,
  submitted?: PlanVersion,
): CondonationPlanDetail {
  const seen = asSeenByStudent(plan, submitted);
  if (!isSeenInReview(plan.status) || !submitted?.content) return seen;
  return {
    ...seen,
    activities: submitted.content.activities.map((activity, index) => ({
      ...activity,
      id: `${submitted.id}-${index}`,
    })),
  };
}

/** Stored statuses that match the status a student filters by. */
export function statusesSeenByStudent(status: Status): Status[] {
  if (status === Status.REJECTED) return [];
  if (status === Status.IN_REVIEW) return [...SEEN_IN_REVIEW];
  return [status];
}
