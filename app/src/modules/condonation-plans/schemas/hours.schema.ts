import { z } from 'zod';

/** Largest number of hours one activity or one execution may carry. */
const MAX_ACTIVITY_HOURS = 2000;

/** Hours are stored with two decimals (DECIMAL(7, 2)). */
const HOURS_DECIMALS = 100;

/** Positive number of hours with at most two decimals. */
export const hoursSchema = z
  .number()
  .positive()
  .max(MAX_ACTIVITY_HOURS)
  .refine(
    (value) => Number.isInteger(Number((value * HOURS_DECIMALS).toFixed(6))),
    { message: 'Use at most two decimals.' },
  );
