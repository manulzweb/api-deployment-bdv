import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  CondonationPlanStatus as Status,
  TrafficLight,
} from '../../../common/enums/index.js';
import {
  assertPlanEditable,
  assertPlanInExecution,
  assertPlanTransition,
  isAllowedPlanTransition,
  isPlanLocked,
  TRAFFIC_LIGHT_BY_RESULT,
} from './plan-status.rules.js';

describe('plan status rules (F9)', () => {
  it.each([
    [Status.DRAFT, Status.IN_REVIEW],
    [Status.IN_REVIEW, Status.APPROVED],
    [Status.IN_REVIEW, Status.REJECTED],
    [Status.REJECTED, Status.IN_REVIEW],
    [Status.REJECTED, Status.RETURNED],
    [Status.RETURNED, Status.CORRECTED],
    [Status.RETURNED, Status.IN_REVIEW],
    [Status.CORRECTED, Status.RETURNED],
    [Status.CORRECTED, Status.IN_REVIEW],
    [Status.APPROVED, Status.IN_PROGRESS],
    [Status.IN_PROGRESS, Status.REPORT_SUBMITTED],
    [Status.REPORT_SUBMITTED, Status.COMPLETED],
    [Status.REPORT_SUBMITTED, Status.PARTIAL],
    [Status.REPORT_SUBMITTED, Status.NOT_COMPLETED],
    [Status.DRAFT, Status.ANNULLED],
    [Status.IN_PROGRESS, Status.ANNULLED],
    [Status.PARTIAL, Status.ANNULLED],
    [Status.NOT_COMPLETED, Status.ANNULLED],
  ])('allows %s -> %s', (from, to) => {
    expect(isAllowedPlanTransition(from, to)).toBe(true);
  });

  it.each([
    [Status.DRAFT, Status.APPROVED],
    [Status.IN_REVIEW, Status.IN_PROGRESS],
    [Status.REJECTED, Status.APPROVED],
    [Status.REJECTED, Status.CORRECTED],
    [Status.IN_REVIEW, Status.RETURNED],
    [Status.CORRECTED, Status.APPROVED],
    [Status.APPROVED, Status.REPORT_SUBMITTED],
    [Status.IN_PROGRESS, Status.COMPLETED],
    [Status.COMPLETED, Status.IN_PROGRESS],
    [Status.NOT_COMPLETED, Status.DRAFT],
    [Status.COMPLETED, Status.ANNULLED],
    [Status.ANNULLED, Status.DRAFT],
  ])('refuses %s -> %s with a 409', (from, to) => {
    expect(isAllowedPlanTransition(from, to)).toBe(false);
    expect(() => assertPlanTransition(from, to)).toThrow(ConflictException);
  });

  it('locks the general data outside the draft and the correction', () => {
    expect(isPlanLocked(Status.DRAFT)).toBe(false);
    expect(isPlanLocked(Status.REJECTED)).toBe(false);
    expect(isPlanLocked(Status.RETURNED)).toBe(false);
    expect(isPlanLocked(Status.CORRECTED)).toBe(false);
    for (const status of [
      Status.IN_REVIEW,
      Status.APPROVED,
      Status.IN_PROGRESS,
      Status.REPORT_SUBMITTED,
      Status.COMPLETED,
    ]) {
      expect(isPlanLocked(status)).toBe(true);
      expect(() => assertPlanEditable(status)).toThrow(ConflictException);
    }
  });

  it('records activities only while the plan is APPROVED or IN_PROGRESS', () => {
    expect(() => assertPlanInExecution(Status.APPROVED)).not.toThrow();
    expect(() => assertPlanInExecution(Status.IN_PROGRESS)).not.toThrow();
    expect(() => assertPlanInExecution(Status.REPORT_SUBMITTED)).toThrow(
      ConflictException,
    );
    expect(() => assertPlanInExecution(Status.DRAFT)).toThrow(
      ConflictException,
    );
  });

  it('maps each result to its semaphore', () => {
    expect(TRAFFIC_LIGHT_BY_RESULT).toEqual({
      [Status.COMPLETED]: TrafficLight.GREEN,
      [Status.PARTIAL]: TrafficLight.YELLOW,
      [Status.NOT_COMPLETED]: TrafficLight.RED,
    });
  });
});
