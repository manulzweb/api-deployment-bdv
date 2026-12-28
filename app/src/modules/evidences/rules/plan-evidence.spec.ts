import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CondonationPlanStatus as Status } from '../../../common/enums/index.js';
import {
  assertPlanAcceptsEvidence,
  planAcceptsEvidence,
} from './plan-evidence.js';

describe('planAcceptsEvidence', () => {
  it.each([
    Status.DRAFT,
    Status.REJECTED,
    Status.RETURNED,
    Status.CORRECTED,
    Status.APPROVED,
    Status.IN_PROGRESS,
  ])('accepts evidences in %s', (status) => {
    expect(planAcceptsEvidence(status)).toBe(true);
    expect(() => assertPlanAcceptsEvidence(status)).not.toThrow();
  });

  it.each([
    Status.IN_REVIEW,
    Status.REPORT_SUBMITTED,
    Status.COMPLETED,
    Status.PARTIAL,
    Status.NOT_COMPLETED,
  ])('locks the plan in %s with a 409', (status) => {
    expect(planAcceptsEvidence(status)).toBe(false);
    expect(() => assertPlanAcceptsEvidence(status)).toThrow(ConflictException);
  });

  it.each([Status.REJECTED, Status.CORRECTED])(
    'keeps a student out in %s without naming the status',
    (status) => {
      expect(planAcceptsEvidence(status, true)).toBe(false);
      expect(() => assertPlanAcceptsEvidence(status, true)).toThrow(
        'The condonation plan does not accept evidences now.',
      );
    },
  );

  it('lets a student add files to a returned plan', () => {
    expect(planAcceptsEvidence(Status.RETURNED, true)).toBe(true);
  });
});
