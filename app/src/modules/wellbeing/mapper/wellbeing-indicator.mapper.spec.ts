import { describe, expect, it } from 'vitest';
import {
  WellbeingDimension,
  WellbeingScale,
} from '../../../common/enums/index.js';
import { wellbeingIndicatorResponseSchema } from '../schemas/wellbeing-indicator-response.schema.js';
import type { WellbeingIndicator } from '../wellbeing.types.js';
import { WellbeingIndicatorMapper } from './wellbeing-indicator.mapper.js';

const at = new Date('2027-03-01T15:00:00.000Z');

const indicator: WellbeingIndicator = {
  id: 'wb-1',
  iesId: 'ies-1',
  trackingRecordId: 'rec-1',
  beneficiaryId: 'ben-1',
  periodId: 'period-1',
  dimension: WellbeingDimension.LIFE_PROJECT,
  indicator: 'ACTION_PLAN',
  scale: WellbeingScale.NUMERIC,
  value: '3',
  notes: null,
  registeredById: 'user-1',
  updatedById: 'user-2',
  createdAt: at,
  updatedAt: at,
};

describe('WellbeingIndicatorMapper', () => {
  it('returns NUMERIC values as integers and dates as ISO text', () => {
    const response = WellbeingIndicatorMapper.toResponse(indicator);
    expect(response).toMatchObject({
      value: 3,
      createdAt: '2027-03-01T15:00:00.000Z',
    });
    expect(wellbeingIndicatorResponseSchema.parse(response)).toEqual(response);
  });

  it('keeps rows without a scale readable, with scale null', () => {
    const response = WellbeingIndicatorMapper.toResponse({
      ...indicator,
      dimension: WellbeingDimension.WELLBEING,
      indicator: 'motivation',
      scale: null,
      value: 'HIGH',
    });
    expect(response).toMatchObject({
      indicator: 'motivation',
      scale: null,
      value: 'HIGH',
    });
    expect(wellbeingIndicatorResponseSchema.parse(response)).toEqual(response);
  });

  it('maps a page without touching its metadata', () => {
    const meta = {
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    };
    expect(
      WellbeingIndicatorMapper.toPageResponse({ data: [indicator], meta }),
    ).toEqual({
      data: [WellbeingIndicatorMapper.toResponse(indicator)],
      meta,
    });
  });
});
