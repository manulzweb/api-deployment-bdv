import type { PlanProgress } from '../condonation-plans.types.js';

/** Percentages keep two decimals. */
const PERCENT_HUNDREDTHS = 10_000;

/**
 * Executed against committed hours (F9 step 7). The percentage is not capped:
 * more than 100 means the beneficiary did more than committed. A plan without
 * intensity (rows loaded before HU-15) reports 0 %.
 */
export function planProgress(
  completedHours: number,
  intensityHours: number | null,
): PlanProgress {
  const intensity = intensityHours ?? 0;
  const completionPercentage =
    intensity > 0
      ? Math.round((completedHours / intensity) * PERCENT_HUNDREDTHS) / 100
      : 0;
  return {
    completedHours,
    totalIntensityHours: intensity,
    completionPercentage,
  };
}
