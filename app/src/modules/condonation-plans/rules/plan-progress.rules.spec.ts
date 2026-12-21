import { describe, expect, it } from 'vitest';
import { planProgress } from './plan-progress.rules.js';

describe('planProgress (F9 step 7)', () => {
  it('compares executed with committed hours, with two decimals', () => {
    expect(planProgress(10, 30)).toEqual({
      completedHours: 10,
      totalIntensityHours: 30,
      completionPercentage: 33.33,
    });
  });

  it('does not cap the percentage when more hours were executed', () => {
    expect(planProgress(45, 40).completionPercentage).toBe(112.5);
  });

  it('reports 0 % for a plan without intensity', () => {
    expect(planProgress(5, null)).toEqual({
      completedHours: 5,
      totalIntensityHours: 0,
      completionPercentage: 0,
    });
  });
});
