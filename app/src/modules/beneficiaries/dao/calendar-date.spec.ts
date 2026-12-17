import { describe, expect, it } from 'vitest';
import { calendarDateToUtcDate, dateToCalendarDate } from './calendar-date.js';

describe('calendar date helpers', () => {
  it('stores a day at UTC midnight, not at the local midnight', () => {
    expect(calendarDateToUtcDate('2026-12-11').toISOString()).toBe(
      '2026-12-11T00:00:00.000Z',
    );
  });

  it('reads a DATE column as the original calendar day', () => {
    expect(dateToCalendarDate(new Date('2026-12-11T00:00:00.000Z'))).toBe(
      '2026-12-11',
    );
  });

  it.each(['2026-01-01', '2026-02-28', '2026-12-31'])(
    'round-trips %s without moving the day',
    (day) => {
      expect(dateToCalendarDate(calendarDateToUtcDate(day))).toBe(day);
    },
  );
});
