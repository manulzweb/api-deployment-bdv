/** Suffix that makes a calendar day an instant at UTC midnight. */
const UTC_MIDNIGHT = 'T00:00:00.000Z';

/** Length of an `YYYY-MM-DD` calendar day. */
const CALENDAR_DATE_LENGTH = 10;

/**
 * Converts a calendar day into the instant PostgreSQL stores in a DATE
 * column. Fixing the time at UTC midnight keeps the day stable: using the
 * local zone would move it backwards in Colombia (UTC-5).
 */
export function calendarDateToUtcDate(calendarDate: string): Date {
  return new Date(`${calendarDate}${UTC_MIDNIGHT}`);
}

/** Reads a DATE column back as its calendar day, without a timezone shift. */
export function dateToCalendarDate(value: Date): string {
  return value.toISOString().slice(0, CALENDAR_DATE_LENGTH);
}
