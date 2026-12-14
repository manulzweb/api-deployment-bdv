import { describe, expect, it } from 'vitest';
import { selfReportQuerySchema } from './self-report-query.schema.js';

describe('selfReportQuerySchema', () => {
  it('applies the default pagination', () => {
    expect(selfReportQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
  });

  it('reads date-only filters as whole days in Colombia', () => {
    expect(
      selfReportQuerySchema.parse({
        dateFrom: '2027-03-01',
        dateTo: '2027-03-31',
      }),
    ).toMatchObject({
      dateFrom: new Date('2027-03-01T05:00:00.000Z'),
      dateTo: new Date('2027-04-01T04:59:59.999Z'),
    });
  });

  it('accepts the same day as both limits', () => {
    expect(
      selfReportQuerySchema.safeParse({
        dateFrom: '2027-03-01',
        dateTo: '2027-03-01',
      }).success,
    ).toBe(true);
  });

  it.each([
    ['dateFrom after dateTo', { dateFrom: '2027-04-01', dateTo: '2027-03-01' }],
    ['an invalid date', { dateFrom: 'yesterday' }],
    ['a limit above 100', { limit: '101' }],
    ['page 0', { page: '0' }],
    ['an unknown filter', { trend: 'ON_ALERT' }],
    ['a document longer than 30', { documentNumber: '1'.repeat(31) }],
    ['an empty IES id', { iesId: '' }],
  ])('rejects %s', (_case, query) => {
    expect(selfReportQuerySchema.safeParse(query).success).toBe(false);
  });
});
