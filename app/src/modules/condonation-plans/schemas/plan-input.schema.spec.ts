import { describe, expect, it } from 'vitest';
import { PlanReviewDecision } from '../../../common/enums/index.js';
import { createPlanSchema } from './create-plan.schema.js';
import { evaluatePlanSchema } from './evaluate-plan.schema.js';
import { recordExecutionSchema } from './record-execution.schema.js';
import { reviewPlanSchema } from './review-plan.schema.js';
import { updatePlanSchema } from './update-plan.schema.js';

const validPlan = {
  beneficiaryId: 'student-1',
  periodId: 'period-1',
  modality: 'Social service',
  year: 2026,
  objectives: 'Objectives',
  durationValue: 12,
  durationUnit: 'WEEKS',
  startDate: '2026-08-01',
  endDate: '2026-11-30',
  activities: [{ catalogItemId: 'activity-volunteering', committedHours: 30 }],
};

describe('condonation plan input schemas', () => {
  it('accepts a valid plan and refuses unknown fields', () => {
    expect(createPlanSchema.safeParse(validPlan).success).toBe(true);
    expect(
      createPlanSchema.safeParse({ ...validPlan, status: 'APPROVED' }).success,
    ).toBe(false);
  });

  it('requires at least one activity', () => {
    expect(
      createPlanSchema.safeParse({ ...validPlan, activities: [] }).success,
    ).toBe(false);
  });

  it.each([0, -1, 10.125, 2000.01])('refuses %s committed hours', (hours) => {
    expect(
      createPlanSchema.safeParse({
        ...validPlan,
        activities: [{ catalogItemId: 'a', committedHours: hours }],
      }).success,
    ).toBe(false);
  });

  it('accepts hours with two decimals', () => {
    expect(
      createPlanSchema.safeParse({
        ...validPlan,
        activities: [{ catalogItemId: 'a', committedHours: 10.35 }],
      }).success,
    ).toBe(true);
  });

  it('needs at least one field to update and never changes the beneficiary', () => {
    expect(updatePlanSchema.safeParse({}).success).toBe(false);
    expect(updatePlanSchema.safeParse({ modality: 'New' }).success).toBe(true);
    expect(
      updatePlanSchema.safeParse({ beneficiaryId: 'student-2' }).success,
    ).toBe(false);
  });

  it('requires observations to reject, not to approve', () => {
    expect(
      reviewPlanSchema.safeParse({ decision: PlanReviewDecision.REJECT })
        .success,
    ).toBe(false);
    expect(
      reviewPlanSchema.safeParse({
        decision: PlanReviewDecision.REJECT,
        observations: '   ',
      }).success,
    ).toBe(false);
    expect(
      reviewPlanSchema.safeParse({ decision: PlanReviewDecision.APPROVE })
        .success,
    ).toBe(true);
  });

  it('only accepts the three final results', () => {
    expect(evaluatePlanSchema.safeParse({ result: 'COMPLETED' }).success).toBe(
      true,
    );
    expect(evaluatePlanSchema.safeParse({ result: 'APPROVED' }).success).toBe(
      false,
    );
  });

  it('requires a description for an execution', () => {
    expect(
      recordExecutionSchema.safeParse({
        planActivityId: 'a',
        executedOn: '2026-09-10',
        hours: 2,
      }).success,
    ).toBe(false);
  });
});
