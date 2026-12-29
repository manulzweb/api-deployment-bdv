import { ConflictException } from '@nestjs/common';
import {
  CondonationPlanStatus as Status,
  TrafficLight,
} from '../../../common/enums/index.js';

/** Results the Secretariat may give to an activity report (F9 step 8). */
export type EvaluationResult =
  Status.COMPLETED | Status.PARTIAL | Status.NOT_COMPLETED;

/**
 * Transitions of functional design F9, in order. Phase 1 is the proposal
 * (DRAFT to APPROVED, with REJECTED reopening it). The operator stands between
 * the Secretariat and the student: it corrects a rejected plan or returns it
 * (RETURNED), and checks the answer (CORRECTED) before sending it again. Phase 2 is the execution
 * and its report. The three results are final, except that the Secretariat
 * may annul a plan that did not complete, so it stops blocking the closure.
 */
const TRANSITIONS: Record<Status, readonly Status[]> = {
  [Status.DRAFT]: [Status.IN_REVIEW, Status.ANNULLED],
  [Status.IN_REVIEW]: [Status.APPROVED, Status.REJECTED, Status.ANNULLED],
  [Status.REJECTED]: [Status.IN_REVIEW, Status.RETURNED, Status.ANNULLED],
  // The operator may send it again even if the student never answers.
  [Status.RETURNED]: [Status.CORRECTED, Status.IN_REVIEW, Status.ANNULLED],
  [Status.CORRECTED]: [Status.IN_REVIEW, Status.RETURNED, Status.ANNULLED],
  [Status.APPROVED]: [Status.IN_PROGRESS, Status.ANNULLED],
  [Status.IN_PROGRESS]: [Status.REPORT_SUBMITTED, Status.ANNULLED],
  [Status.REPORT_SUBMITTED]: [
    Status.COMPLETED,
    Status.PARTIAL,
    Status.NOT_COMPLETED,
    Status.ANNULLED,
  ],
  [Status.COMPLETED]: [],
  [Status.PARTIAL]: [Status.ANNULLED],
  [Status.NOT_COMPLETED]: [Status.ANNULLED],
  [Status.ANNULLED]: [],
};

/** The operator may change the general data only in these statuses. */
const EDITABLE_STATUSES: readonly Status[] = [
  Status.DRAFT,
  Status.REJECTED,
  Status.RETURNED,
  Status.CORRECTED,
];

/** A plan in these statuses blocks another plan with overlapping dates. */
export const ACTIVE_STATUSES: readonly Status[] = [
  Status.IN_REVIEW,
  Status.APPROVED,
  Status.IN_PROGRESS,
  Status.REPORT_SUBMITTED,
];

/** Executed activities are recorded only while the plan runs. */
const EXECUTION_STATUSES: readonly Status[] = [
  Status.APPROVED,
  Status.IN_PROGRESS,
];

/** Semaphore of each result: green, yellow or red. */
export const TRAFFIC_LIGHT_BY_RESULT: Record<EvaluationResult, TrafficLight> = {
  [Status.COMPLETED]: TrafficLight.GREEN,
  [Status.PARTIAL]: TrafficLight.YELLOW,
  [Status.NOT_COMPLETED]: TrafficLight.RED,
};

export function isAllowedPlanTransition(from: Status, to: Status): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Outside the draft and the correction of a rejection, the general data of the plan is locked. */
export function isPlanLocked(status: Status): boolean {
  return !EDITABLE_STATUSES.includes(status);
}

/** Throws 409 when the plan cannot move from `from` to `to`. */
export function assertPlanTransition(from: Status, to: Status): void {
  if (!isAllowedPlanTransition(from, to)) {
    throw new ConflictException(
      `A condonation plan cannot change from ${from} to ${to}.`,
    );
  }
}

/** Throws 409 when the general data of the plan is locked. */
export function assertPlanEditable(status: Status): void {
  if (isPlanLocked(status)) {
    throw new ConflictException(
      `A condonation plan in ${status} cannot be edited; only DRAFT, REJECTED, RETURNED and CORRECTED plans can.`,
    );
  }
}

/**
 * Throws 409 unless the plan is APPROVED or IN_PROGRESS. The status is left
 * out for a student, who must not learn of a rejection.
 */
export function assertPlanInExecution(status: Status, byStudent = false): void {
  if (!EXECUTION_STATUSES.includes(status)) {
    if (byStudent) {
      throw new ConflictException(
        'Executed activities are recorded only in APPROVED or IN_PROGRESS plans.',
      );
    }
    throw new ConflictException(
      `Executed activities are recorded only in APPROVED or IN_PROGRESS plans; this one is ${status}.`,
    );
  }
}
