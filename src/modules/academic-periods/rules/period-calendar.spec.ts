import { describe, expect, it } from 'vitest';
import type { PeriodCalendar } from '../academic-periods.types.js';
import { assertCoherentCalendar } from './period-calendar.js';

const day = (date: string) => new Date(`2027-${date}`);

const valid: PeriodCalendar = {
  startDate: day('01-15'),
  endDate: day('06-30'),
  gradeDeadline: day('06-30'),
  gradeCutoffWindows: [{ startDate: day('01-15'), endDate: day('06-30') }],
  selfReportWindows: [],
};

describe('assertCoherentCalendar', () => {
  it('accepts windows and a deadline on the limits of the period', () => {
    expect(() => assertCoherentCalendar(valid)).not.toThrow();
  });

  it.each<[string, Partial<PeriodCalendar>]>([
    ['an end before the start', { endDate: day('01-01') }],
    ['a deadline on the start', { gradeDeadline: day('01-15') }],
    ['a deadline after the end', { gradeDeadline: day('07-01') }],
    [
      'a window that ends before it starts',
      {
        gradeCutoffWindows: [
          { startDate: day('03-02'), endDate: day('03-01') },
        ],
      },
    ],
    [
      'a window outside the period',
      {
        selfReportWindows: [{ startDate: day('06-01'), endDate: day('07-01') }],
      },
    ],
  ])('rejects %s', (_case, changes) => {
    expect(() => assertCoherentCalendar({ ...valid, ...changes })).toThrow();
  });
});
