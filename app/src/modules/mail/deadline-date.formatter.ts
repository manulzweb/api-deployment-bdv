const PROGRAM_TIME_ZONE = 'America/Bogota';

const DEADLINE_DATE_FORMAT = new Intl.DateTimeFormat('es-CO', {
  timeZone: PROGRAM_TIME_ZONE,
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** Formats a deadline in the program's Colombia timezone. */
export function formatDeadlineDate(value: Date): string {
  return DEADLINE_DATE_FORMAT.format(value);
}
