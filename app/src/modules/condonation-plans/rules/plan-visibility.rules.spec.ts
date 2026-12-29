import { describe, expect, it } from 'vitest';
import { CondonationPlanStatus as Status } from '../../../common/enums/index.js';
import type {
  CondonationPlan,
  PlanVersion,
} from '../condonation-plans.types.js';
import {
  asSeenByStudent,
  statusesSeenByStudent,
} from './plan-visibility.rules.js';

const plan = (status: Status) =>
  ({
    status,
    reviewNotes: 'Fix the dates.',
    version: 3,
    rejectionCount: 2,
    modality: 'Correction in progress',
    updatedAt: new Date('2026-12-28T10:00:00Z'),
  }) as CondonationPlan;

const submittedAt = new Date('2026-12-20T10:00:00Z');
const submitted = {
  submittedAt,
  content: { modality: 'As submitted', activities: [] as object[] },
} as PlanVersion;

describe('plan visibility rules', () => {
  it.each([Status.IN_REVIEW, Status.REJECTED])(
    'shows a plan in %s as it was submitted, without any sign of a rejection',
    (status) => {
      expect(asSeenByStudent(plan(status), submitted)).toEqual({
        status: Status.IN_REVIEW,
        reviewNotes: null,
        version: 1,
        rejectionCount: 0,
        modality: 'As submitted',
        updatedAt: submittedAt,
      });
    },
  );

  it('keeps hidden a rejection that the operator corrected by itself', () => {
    expect(asSeenByStudent(plan(Status.APPROVED))).toMatchObject({
      status: Status.APPROVED,
      version: 1,
      rejectionCount: 0,
    });
  });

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
