import { formatDeadlineDate } from './deadline-date.formatter.js';

describe('formatDeadlineDate', () => {
  it('formats dates in America/Bogota', () => {
    // The spaces around "p. m." change between ICU versions.
    expect(formatDeadlineDate(new Date('2026-12-14T17:30:00.000Z'))).toMatch(
      /^14 de diciembre de 2026.*12:30\s?p\.\s?m\.$/,
    );
  });
});
