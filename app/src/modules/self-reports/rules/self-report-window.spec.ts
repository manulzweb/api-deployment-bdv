import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { PeriodStatus } from '../../../common/enums/index.js';
import {
  dateInputSchema,
  endOfDayInputSchema,
} from '../../../common/schemas/date.schema.js';
import type {
  AcademicPeriod,
  DateWindow,
} from '../../academic-periods/academic-periods.types.js';
import { findOpenWindow, isWindowOpen } from './self-report-window.js';

// Same conversion as the period API: start of day and end of day in Colombia.
const window = (
  name: string | undefined,
  start: string,
  end: string,
): DateWindow => ({
  name,
  startDate: dateInputSchema.parse(start),
  endDate: endOfDayInputSchema.parse(end),
});

const period = (id: string, windows: DateWindow[]): AcademicPeriod => ({
  id,
  code: id,
  status: PeriodStatus.OPEN,
  startDate: new Date('2027-01-01T05:00:00.000Z'),
  endDate: new Date('2027-12-31T04:59:59.999Z'),
  gradeDeadline: new Date('2027-12-01T04:59:59.999Z'),
  gradeCutoffWindows: [],
  selfReportWindows: windows,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const march = window('March', '2027-03-01', '2027-03-31');
const at = (iso: string) => new Date(iso);

describe('isWindowOpen (America/Bogota, -05:00)', () => {
  it.each([
    ['before the opening day', '2027-02-28T12:00:00.000Z', false],
    [
      'one millisecond before 00:00 in Colombia',
      '2027-03-01T04:59:59.999Z',
      false,
    ],
    ['at 00:00 of the first day in Colombia', '2027-03-01T05:00:00.000Z', true],
    ['during the window', '2027-03-15T15:00:00.000Z', true],
    [
      'on the last day at 23:59:59.999 in Colombia',
      '2027-04-01T04:59:59.999Z',
      true,
    ],
    ['at 00:00 of the next day in Colombia', '2027-04-01T05:00:00.000Z', false],
  ])('%s → %s', (_case, instant, expected) => {
    expect(isWindowOpen(march, at(instant))).toBe(expected);
  });

  it('keeps the last day open in Colombia although it is already the next day in UTC', () => {
    expect(isWindowOpen(march, at('2027-04-01T02:00:00.000Z'))).toBe(true);
  });
});

describe('findOpenWindow', () => {
  it('returns null without periods, without windows or outside every window', () => {
    expect(findOpenWindow([], at('2027-03-10T12:00:00Z'))).toBeNull();
    expect(
      findOpenWindow([period('p1', [])], at('2027-03-10T12:00:00Z')),
    ).toBeNull();
    expect(
      findOpenWindow([period('p1', [march])], at('2027-05-10T12:00:00Z')),
    ).toBeNull();
  });

  it('returns the open window with its period and name', () => {
    expect(
      findOpenWindow([period('p1', [march])], at('2027-03-10T12:00:00Z')),
    ).toEqual({
      periodId: 'p1',
      windowName: 'March',
      startDate: march.startDate,
      endDate: march.endDate,
    });
  });

  it('uses the configured windows, not the four default months', () => {
    const custom = window('Custom', '2027-05-10', '2027-05-20');

    expect(
      findOpenWindow([period('p1', [custom])], at('2027-05-15T12:00:00Z')),
    ).toMatchObject({
      windowName: 'Custom',
    });
    expect(
      findOpenWindow([period('p1', [custom])], at('2027-03-15T12:00:00Z')),
    ).toBeNull();
  });

  it('answers 409 when two windows are open at once, in one or several periods', () => {
    const overlap = window('Overlap', '2027-03-20', '2027-04-10');
    const now = at('2027-03-25T12:00:00Z');

    expect(() => findOpenWindow([period('p1', [march, overlap])], now)).toThrow(
      ConflictException,
    );
    expect(() =>
      findOpenWindow([period('p1', [march]), period('p2', [overlap])], now),
    ).toThrow(ConflictException);
  });

  it('answers 409 when the open window has no name or a name longer than 50', () => {
    const now = at('2027-03-10T12:00:00Z');
    const unnamed = window(undefined, '2027-03-01', '2027-03-31');
    const longName = window('x'.repeat(51), '2027-03-01', '2027-03-31');

    expect(() => findOpenWindow([period('p1', [unnamed])], now)).toThrow(
      ConflictException,
    );
    expect(() => findOpenWindow([period('p1', [longName])], now)).toThrow(
      ConflictException,
    );
    expect(
      findOpenWindow(
        [period('p1', [window('x'.repeat(50), '2027-03-01', '2027-03-31')])],
        now,
      ),
    ).not.toBeNull();
  });
});
