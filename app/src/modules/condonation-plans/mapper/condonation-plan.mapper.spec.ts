import { describe, expect, it } from 'vitest';
import {
  CondonationPlanStatus as Status,
  DurationUnit,
  EvidenceStatus,
} from '../../../common/enums/index.js';
import type { CondonationPlanDetail } from '../condonation-plans.types.js';
import { planDetailResponseSchema } from '../schemas/plan-response.schema.js';
import { CondonationPlanMapper } from './condonation-plan.mapper.js';

const plan = (status: Status): CondonationPlanDetail => ({
  id: 'plan-1',
  iesId: 'ies-a',
  beneficiaryId: 'student-1',
  periodId: 'period-1',
  modality: 'Social service',
  year: 2026,
  objectives: 'Objectives',
  description: null,
  durationValue: 12,
  durationUnit: DurationUnit.WEEKS,
  intensityHours: 40,
  startDate: '2026-08-01',
  endDate: '2026-11-30',
  status,
  reviewNotes: null,
  version: 1,
  rejectionCount: 0,
  trafficLight: null,
  createdById: 'user-1',
  approvedById: null,
  approvedAt: null,
  createdAt: new Date('2026-07-01T15:00:00Z'),
  updatedAt: new Date('2026-07-02T15:00:00Z'),
  activities: [
    {
      id: 'activity-1',
      catalogItemId: 'activity-volunteering',
      description: null,
      committedHours: 40,
    },
  ],
  completedHours: 10,
  evidenceCounts: {
    [EvidenceStatus.PENDING]: 1,
    [EvidenceStatus.ACCEPTED]: 0,
    [EvidenceStatus.REJECTED]: 2,
  },
});

describe('CondonationPlanMapper', () => {
  it('builds a detail that matches the response schema', () => {
    const response = CondonationPlanMapper.toDetail(plan(Status.DRAFT));

    expect(planDetailResponseSchema.parse(response)).toEqual(response);
    expect(response).toMatchObject({
      startDate: '2026-08-01',
      createdAt: '2026-07-01T15:00:00.000Z',
      isLocked: false,
      progress: {
        completedHours: 10,
        totalIntensityHours: 40,
        completionPercentage: 25,
      },
      evidenceCounts: { PENDING: 1, ACCEPTED: 0, REJECTED: 2 },
    });
  });

  it('derives the lock from the status', () => {
    expect(
      CondonationPlanMapper.toDetail(plan(Status.IN_REVIEW)).isLocked,
    ).toBe(true);
    expect(CondonationPlanMapper.toDetail(plan(Status.REJECTED)).isLocked).toBe(
      false,
    );
  });

  it('lists only the active catalog fields', () => {
    expect(
      CondonationPlanMapper.toCatalogItem({
        id: 'activity-other',
        name: 'Otra',
        isOther: true,
        active: true,
      }),
    ).toEqual({ id: 'activity-other', name: 'Otra', isOther: true });
  });
});
