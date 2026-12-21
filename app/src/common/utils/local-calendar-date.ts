const COLOMBIA_UTC_OFFSET_MS = 5 * 60 * 60 * 1000;
const CALENDAR_DATE_LENGTH = 10;

/** Returns today's calendar date (`YYYY-MM-DD`) in Colombia (`America/Bogota`). */
export function todayColombiaCalendarDate(now = new Date()): string {
  return new Date(now.getTime() - COLOMBIA_UTC_OFFSET_MS)
    .toISOString()
    .slice(0, CALENDAR_DATE_LENGTH);
}
