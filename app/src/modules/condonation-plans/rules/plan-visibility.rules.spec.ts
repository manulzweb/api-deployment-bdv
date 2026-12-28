import { describe, expect, it } from 'vitest';
import { CondonationPlanStatus as Status } from '../../../common/enums/index.js';
import type { CondonationPlan } from '../condonation-plans.types.js';
import {
  asSeenByStudent,
  statusesSeenByStudent,
} from './plan-visibility.rules.js';

const plan = (status: Status) =>
  ({
    status,
    reviewNotes: 'Fix the dates.',
    rejectionCount: 2,
  }) as CondonationPlan;

describe('plan visibility rules', () => {
  it.each([
    [Status.IN_REVIEW, 2],
    [Status.REJECTED, 1],
  ])(
    'shows a plan in %s as in review, without notes nor the new rejection',
    (status, rejectionCount) => {
      expect(asSeenByStudent(plan(status))).toEqual({
        status: Status.IN_REVIEW,
        reviewNotes: null,
        rejectionCount,
      });
    },
  );

  it('shows the note of the operator once the plan is returned', () => {
    expect(asSeenByStudent(plan(Status.RETURNED))).toEqual(
      plan(Status.RETURNED),
    );
  });

  it('never tells a rejected plan apart when filtering', () => {
    expect(statusesSeenByStudent(Status.REJECTED)).toEqual([]);
    expect(statusesSeenByStudent(Status.IN_REVIEW)).toEqual([
      Status.IN_REVIEW,
      Status.REJECTED,
    ]);
    expect(statusesSeenByStudent(Status.APPROVED)).toEqual([Status.APPROVED]);
  });
});
