import { z } from 'zod';

/** ISO 8601 date, with or without time, converted to `Date`. */
export const dateInputSchema = z
  .union([z.iso.datetime({ offset: true }), z.iso.date()])
  .transform((value) => new Date(value));
