import { z } from 'zod';

/**
 * UTC offset of the program (Colombia, America/Bogota). Colombia has no
 * daylight saving time, so the offset is fixed all year.
 */
const PROGRAM_UTC_OFFSET = '-05:00';

const isoDateInput = z.union([z.iso.datetime({ offset: true }), z.iso.date()]);

const isDateOnly = (value: string): boolean => value.length === 10;

/**
 * ISO 8601 date, with or without time, converted to `Date`. A date without
 * time is the START of that day in the program's time zone.
 */
export const dateInputSchema = isoDateInput.transform((value) =>
  isDateOnly(value)
    ? new Date(`${value}T00:00:00.000${PROGRAM_UTC_OFFSET}`)
    : new Date(value),
);

/**
 * ISO 8601 date, with or without time, for limits that include the whole day
 * (deadlines, end dates). A date without time is the END of that day in the
 * program's time zone, so `"2026-12-11"` still allows writing on that day.
 */
export const endOfDayInputSchema = isoDateInput.transform((value) =>
  isDateOnly(value)
    ? new Date(`${value}T23:59:59.999${PROGRAM_UTC_OFFSET}`)
    : new Date(value),
);
