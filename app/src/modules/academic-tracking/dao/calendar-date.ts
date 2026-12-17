const UTC_MIDNIGHT = 'T00:00:00.000Z';
const CALENDAR_DATE_LENGTH = 10;

export function calendarDateToUtcDate(calendarDate: string): Date {
  return new Date(`${calendarDate}${UTC_MIDNIGHT}`);
}

export function dateToCalendarDate(value: Date): string {
  return value.toISOString().slice(0, CALENDAR_DATE_LENGTH);
}
