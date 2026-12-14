import { PeriodStatus } from '../../../common/enums/index.js';
import {
  periodIesConfigResponseSchema,
  periodResponseSchema,
} from '../schemas/period-response.schema.js';
import { PeriodMapper } from './period.mapper.js';

const at = new Date('2027-01-15T00:00:00.000Z');

describe('PeriodMapper', () => {
  it('maps a period, its windows and dates to ISO strings', () => {
    const response = PeriodMapper.toResponse({
      id: 'p1',
      code: '2027-01',
      startDate: at,
      endDate: new Date('2027-06-30T00:00:00.000Z'),
      gradeDeadline: new Date('2027-06-15T00:00:00.000Z'),
      gradeCutoffWindows: [
        { cutoffOrder: 1, startDate: at, endDate: new Date('2027-03-10') },
      ],
      selfReportWindows: [],
      status: PeriodStatus.SCHEDULED,
      createdAt: at,
      updatedAt: at,
    });

    expect(response.gradeCutoffWindows[0]).toEqual({
      cutoffOrder: 1,
      startDate: '2027-01-15T00:00:00.000Z',
      endDate: '2027-03-10T00:00:00.000Z',
    });
    expect(periodResponseSchema.parse(response)).toEqual(response);
  });

  it('keeps the empty dates of a per-IES setting as null', () => {
    const response = PeriodMapper.toIesConfigResponse({
      id: 'c1',
      periodId: 'p1',
      iesId: 'ies-1',
      extendedDeadline: null,
      extensionReason: null,
      closed: true,
      closedAt: at,
      closingReason: 'Done',
      closureRequestedAt: at,
      closureRequestedById: 'user-1',
      closureRequestReason: 'Please close',
      createdAt: at,
      updatedAt: at,
    });

    expect(response).toMatchObject({
      extendedDeadline: null,
      closedAt: '2027-01-15T00:00:00.000Z',
      closureRequestedAt: '2027-01-15T00:00:00.000Z',
      closureRequestedById: 'user-1',
      closureRequestReason: 'Please close',
    });
    expect(periodIesConfigResponseSchema.parse(response)).toEqual(response);
  });
});
