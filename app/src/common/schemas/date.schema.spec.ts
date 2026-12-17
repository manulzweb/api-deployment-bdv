import { describe, expect, it } from 'vitest';
import { dateInputSchema, endOfDayInputSchema } from './date.schema.js';

describe('date input schemas', () => {
  it('reads a date without time as the start of the day in Colombia', () => {
    expect(dateInputSchema.parse('2026-12-11').toISOString()).toBe(
      '2026-12-11T05:00:00.000Z',
    );
  });

  it('reads a date without time as the end of the day in Colombia', () => {
    expect(endOfDayInputSchema.parse('2026-12-11').toISOString()).toBe(
      '2026-12-12T04:59:59.999Z',
    );
  });

  it('keeps the exact instant when the time and offset are given', () => {
    const value = '2026-12-11T10:00:00-05:00';

    expect(dateInputSchema.parse(value).toISOString()).toBe(
      '2026-12-11T15:00:00.000Z',
    );
    expect(endOfDayInputSchema.parse(value).toISOString()).toBe(
      '2026-12-11T15:00:00.000Z',
    );
  });

  it('rejects dates that do not exist', () => {
    expect(endOfDayInputSchema.safeParse('2026-02-30').success).toBe(false);
  });
});
