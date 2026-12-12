import { z } from 'zod';

/** Range accepted for the cohort year of a beneficiary. */
export const COHORT_YEAR_RANGE = { min: 1900, max: 9999 } as const;

export const cohortYearSchema = z
  .number()
  .int()
  .min(COHORT_YEAR_RANGE.min)
  .max(COHORT_YEAR_RANGE.max);
