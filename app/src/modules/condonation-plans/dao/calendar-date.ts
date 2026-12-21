/** Suffix that makes a calendar day an instant at UTC midnight. */
const UTC_MIDNIGHT = 'T00:00:00.000Z';

/** Length of an `YYYY-MM-DD` calendar day. */
const CALENDAR_DATE_LENGTH = 10;

/**
 * Instant PostgreSQL stores in a DATE column for a calendar day. UTC midnight
 * keeps the day stable; the local zone would move it back in Colombia.
 */
export function toDateColumn(calendarDate: string): Date {
  return new Date(`${calendarDate}${UTC_MIDNIGHT}`);
}

/** Reads a DATE column back as its calendar day. */
export function fromDateColumn(value: Date): string {
  return value.toISOString().slice(0, CALENDAR_DATE_LENGTH);
}
