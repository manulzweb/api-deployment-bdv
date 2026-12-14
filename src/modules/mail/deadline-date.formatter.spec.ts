import { formatDeadlineDate } from './deadline-date.formatter.js';

describe('formatDeadlineDate', () => {
  it('formats dates in America/Bogota', () => {
    expect(formatDeadlineDate(new Date('2026-12-14T17:30:00.000Z'))).toBe(
      'Dec 14, 2026, 12:30 PM',
    );
  });
});
