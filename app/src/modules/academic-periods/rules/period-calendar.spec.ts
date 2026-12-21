import { describe, expect, it } from 'vitest';
import type { PeriodCalendar } from '../academic-periods.types.js';
import { assertCoherentCalendar, resolveCutoffs } from './period-calendar.js';

const day = (date: string) => new Date(`2027-${date}`);

const valid: PeriodCalendar = {
  startDate: day('01-15'),
  endDate: day('06-30'),
  gradeDeadline: day('07-01'),
  gradeCutoffWindows: [{ startDate: day('01-15'), endDate: day('06-30') }],
  selfReportWindows: [],
};

describe('assertCoherentCalendar', () => {
  const march = {
    name: 'March',
    startDate: new Date('2027-03-01T05:00:00Z'),
    endDate: new Date('2027-04-01T04:59:59.999Z'),
  };
  it('accepts the entire Colombian reporting month', () => {
    expect(() =>
      assertCoherentCalendar({ ...valid, selfReportWindows: [march] }),
    ).not.toThrow();
  });
  it.each([
    [{ ...march, endDate: new Date('2027-04-01T05:00:00Z') }],
    [{ ...march, startDate: day('05-03'), endDate: day('05-10') }],
    [march, { ...march, name: 'Overlap' }],
    [march, { ...march, startDate: day('06-02'), endDate: day('06-14') }],
    [{ ...march, name: ' ' }],
  ])('rejects invalid report calendars %#', (...windows) => {
    expect(() =>
      assertCoherentCalendar({ ...valid, selfReportWindows: windows }),
    ).toThrow();
  });
  it('accepts windows and a deadline after the end of the period', () => {
    expect(() => assertCoherentCalendar(valid)).not.toThrow();
  });

  it.each<[string, Partial<PeriodCalendar>]>([
    ['an end before the start', { endDate: day('01-01') }],
    ['a deadline on the start', { gradeDeadline: day('01-15') }],
    ['a deadline on the end date', { gradeDeadline: day('06-30') }],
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

it('isolates university exceptions and falls back to the model calendar', () => {
  const base = {
    ...valid.gradeCutoffWindows[0],
    modelId: 'model',
    cutoffOrder: 1,
  };
  const custom = { ...base, iesId: 'A', endDate: day('06-15') };
  const models = [{ modelId: 'model', cutoffs: 1 }];
  expect(resolveCutoffs([base, custom], 'A', models)).toEqual([custom]);
  expect(resolveCutoffs([base, custom], 'B', models)).toEqual([base]);
  expect(resolveCutoffs([base, custom], 'C', [])).toEqual([]);
  expect(() =>
    assertCoherentCalendar({ ...valid, gradeCutoffWindows: [base, base] }),
  ).toThrow();
});

it('rejects scoped self-reports and duplicate implicit cutoff numbers', () => {
  const [window] = valid.gradeCutoffWindows;
  expect(() =>
    assertCoherentCalendar({
      ...valid,
      selfReportWindows: [{ ...window, modelId: 'm', iesId: 'A' }],
    }),
  ).toThrow();
  expect(() =>
    assertCoherentCalendar({
      ...valid,
      gradeCutoffWindows: [window, { ...window, cutoffOrder: 1 }],
    }),
  ).toThrow();
});

it('preserves the original position of common cutoffs when models are interleaved', () => {
  const [window] = valid.gradeCutoffWindows;
  const model = { ...window, modelId: 'm', cutoffOrder: 1 };
  expect(
    resolveCutoffs([model, window], 'A', [{ modelId: 'm', cutoffs: 2 }]),
  ).toEqual([window, model]);
});
