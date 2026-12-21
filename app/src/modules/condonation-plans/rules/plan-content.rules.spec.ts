import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  CondonationPlanStatus as Status,
  DurationUnit,
} from '../../../common/enums/index.js';
import type {
  ActivityCatalogItem,
  CondonationPlan,
} from '../condonation-plans.types.js';
import {
  assertCatalogActivities,
  assertNoOverlappingPlan,
  assertPlanDates,
  datesOverlap,
  totalCommittedHours,
} from './plan-content.rules.js';

const catalog: ActivityCatalogItem[] = [
  { id: 'volunteering', name: 'Voluntariado', isOther: false, active: true },
  { id: 'retired', name: 'Retired', isOther: false, active: false },
  { id: 'other', name: 'Otra', isOther: true, active: true },
];

const activity = (
  catalogItemId: string,
  description: string | null = null,
) => ({
  catalogItemId,
  description,
  committedHours: 10,
});

const plan = (
  id: string,
  status: Status,
  startDate: string,
  endDate: string,
): CondonationPlan => ({
  id,
  status,
  startDate,
  endDate,
  iesId: 'ies-a',
  beneficiaryId: 'student-1',
  periodId: 'period-1',
  modality: 'Social service',
  year: 2026,
  objectives: 'Objectives',
  description: null,
  durationValue: 40,
  durationUnit: DurationUnit.HOURS,
  intensityHours: 40,
  reviewNotes: null,
  version: 1,
  rejectionCount: 0,
  trafficLight: null,
  createdById: 'user-1',
  approvedById: null,
  approvedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
});

describe('plan content rules (F9 steps 1 and 2)', () => {
  describe('dates', () => {
    it('accepts an end after the start', () => {
      expect(() => assertPlanDates('2026-08-01', '2026-08-02')).not.toThrow();
    });

    it.each([
      ['2026-08-01', '2026-08-01'],
      ['2026-08-02', '2026-08-01'],
    ])('refuses start %s and end %s with a 400', (start, end) => {
      expect(() => assertPlanDates(start, end)).toThrow(BadRequestException);
    });
  });

  describe('intensity', () => {
    it('sums the committed hours without floating point drift', () => {
      expect(
        totalCommittedHours([
          { ...activity('volunteering'), committedHours: 0.1 },
          { ...activity('volunteering'), committedHours: 0.2 },
          { ...activity('volunteering'), committedHours: 12.35 },
        ]),
      ).toBe(12.65);
    });
  });

  describe('catalog', () => {
    it('accepts active items and "Other" with a description', () => {
      expect(() =>
        assertCatalogActivities(
          [activity('volunteering'), activity('other', 'Community radio')],
          catalog,
        ),
      ).not.toThrow();
    });

    it.each([null, '   '])(
      'refuses "Other" with description %j',
      (description) => {
        expect(() =>
          assertCatalogActivities([activity('other', description)], catalog),
        ).toThrow(BadRequestException);
      },
    );

    it.each(['retired', 'missing'])('refuses catalog item %s', (id) => {
      expect(() => assertCatalogActivities([activity(id)], catalog)).toThrow(
        BadRequestException,
      );
    });
  });

  describe('overlap', () => {
    const candidate = { startDate: '2026-08-01', endDate: '2026-11-30' };

    it('treats both ends as included days', () => {
      expect(
        datesOverlap(candidate, {
          startDate: '2026-11-30',
          endDate: '2026-12-31',
        }),
      ).toBe(true);
      expect(
        datesOverlap(candidate, {
          startDate: '2026-12-01',
          endDate: '2026-12-31',
        }),
      ).toBe(false);
    });

    it.each([
      Status.IN_REVIEW,
      Status.APPROVED,
      Status.IN_PROGRESS,
      Status.REPORT_SUBMITTED,
    ])('refuses dates that overlap a plan in %s', (status) => {
      expect(() =>
        assertNoOverlappingPlan(candidate, [
          plan('other', status, '2026-09-01', '2027-01-31'),
        ]),
      ).toThrow(ConflictException);
    });

    it.each([
      Status.DRAFT,
      Status.REJECTED,
      Status.COMPLETED,
      Status.PARTIAL,
      Status.NOT_COMPLETED,
    ])('ignores an overlapping plan in %s', (status) => {
      expect(() =>
        assertNoOverlappingPlan(candidate, [
          plan('other', status, '2026-09-01', '2027-01-31'),
        ]),
      ).not.toThrow();
    });

    it('ignores the plan itself', () => {
      expect(() =>
        assertNoOverlappingPlan({ ...candidate, id: 'same' }, [
          plan('same', Status.IN_REVIEW, '2026-08-01', '2026-11-30'),
        ]),
      ).not.toThrow();
    });
  });
});
