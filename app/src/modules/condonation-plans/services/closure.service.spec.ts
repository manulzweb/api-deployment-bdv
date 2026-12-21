import { describe, it, expect } from 'vitest';
import { CondonationPlanStatus } from '../../../common/enums/index.js';
import type { CondonationPlanDetail } from '../condonation-plans.types.js';
import { closePlanSchema } from '../schemas/closure.schema.js';
import { assertClosureReady } from './closure.service.js';

describe('Closure requirements', () => {
  const plan = {
    status: CondonationPlanStatus.COMPLETED,
    activities: [],
    intensityHours: 20,
    completedHours: 20,
    evidenceCounts: { PENDING: 0, ACCEPTED: 1, REJECTED: 1 },
  } as unknown as CondonationPlanDetail;
  it('requires explicit confirmation and a reason', () => {
    expect(closePlanSchema.safeParse({ reason: 'Verified' }).success).toBe(
      false,
    );
    expect(
      closePlanSchema.safeParse({ requirementsVerified: true, reason: ' ' })
        .success,
    ).toBe(false);
  });
  it('allows an accepted replacement and exact completion', () => {
    expect(() => assertClosureReady(plan)).not.toThrow();
  });
  it.each([
    { status: CondonationPlanStatus.PARTIAL },
    { completedHours: 19.99 },
    { evidenceCounts: { PENDING: 0, ACCEPTED: 0, REJECTED: 1 } },
    { evidenceCounts: { PENDING: 1, ACCEPTED: 1, REJECTED: 0 } },
  ])('rejects incomplete requirements %o', (change) => {
    expect(() => assertClosureReady({ ...plan, ...change })).toThrow();
  });
});
