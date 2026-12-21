import { BadRequestException, ConflictException } from '@nestjs/common';
import type {
  ActivityCatalogItem,
  CalendarDate,
  CondonationPlan,
  CondonationPlanDetail,
  PlanActivity,
  PlanContent,
} from '../condonation-plans.types.js';
import { ACTIVE_STATUSES } from './plan-status.rules.js';

/** Hours are stored with two decimals; summing in hundredths avoids drift. */
const HUNDREDTHS = 100;

type CommittedActivity = Omit<PlanActivity, 'id'>;

/** Total intensity of the plan: the sum of the committed hours (F9 step 2). */
export function totalCommittedHours(
  activities: readonly CommittedActivity[],
): number {
  return sumHours(activities.map((activity) => activity.committedHours));
}

/** Sums hours with two decimals, without floating point drift. */
export function sumHours(hours: readonly number[]): number {
  const hundredths = hours.reduce(
    (total, value) => total + Math.round(value * HUNDREDTHS),
    0,
  );
  return hundredths / HUNDREDTHS;
}

/** Throws 400 unless the plan ends after it starts. */
export function assertPlanDates(
  startDate: CalendarDate,
  endDate: CalendarDate,
): void {
  // YYYY-MM-DD strings sort like the days they name.
  if (endDate <= startDate) {
    throw new BadRequestException('endDate must be after startDate.');
  }
}

/**
 * Throws 400 when an activity points to a missing or inactive catalog item,
 * or chooses "Other" without describing the activity.
 */
export function assertCatalogActivities(
  activities: readonly CommittedActivity[],
  catalog: readonly ActivityCatalogItem[],
): void {
  const byId = new Map(catalog.map((item) => [item.id, item]));
  for (const activity of activities) {
    const item = byId.get(activity.catalogItemId);
    if (!item?.active) {
      throw new BadRequestException(
        `Catalog activity "${activity.catalogItemId}" does not exist or is inactive.`,
      );
    }
    if (item.isOther && !activity.description?.trim()) {
      throw new BadRequestException(
        `The activity "${item.name}" needs a description.`,
      );
    }
  }
}

/** Both ranges include their first and last day. */
export function datesOverlap(
  a: { startDate: CalendarDate; endDate: CalendarDate },
  b: { startDate: CalendarDate; endDate: CalendarDate },
): boolean {
  return a.startDate <= b.endDate && a.endDate >= b.startDate;
}

/**
 * Throws 409 when another active plan of the same beneficiary overlaps the
 * dates of `plan` (F9 step 2). `plan.id` is absent for a plan being created.
 */
export function assertNoOverlappingPlan(
  plan: { id?: string; startDate: CalendarDate; endDate: CalendarDate },
  otherPlans: readonly CondonationPlan[],
): void {
  const overlapping = otherPlans.find(
    (other) =>
      other.id !== plan.id &&
      ACTIVE_STATUSES.includes(other.status) &&
      datesOverlap(plan, other),
  );
  if (overlapping) {
    throw new ConflictException(
      `The dates overlap with the active condonation plan "${overlapping.id}" (${overlapping.startDate} to ${overlapping.endDate}).`,
    );
  }
}

/** The content of a stored plan, as a version snapshot keeps it. */
export function planContentOf(plan: CondonationPlanDetail): PlanContent {
  return {
    periodId: plan.periodId,
    modality: plan.modality,
    year: plan.year,
    objectives: plan.objectives,
    description: plan.description,
    durationValue: plan.durationValue,
    durationUnit: plan.durationUnit,
    intensityHours: plan.intensityHours ?? totalCommittedHours(plan.activities),
    startDate: plan.startDate,
    endDate: plan.endDate,
    activities: plan.activities.map(
      ({ catalogItemId, description, committedHours }) => ({
        catalogItemId,
        description,
        committedHours,
      }),
    ),
  };
}
