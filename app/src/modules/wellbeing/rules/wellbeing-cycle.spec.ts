import { describe, it, expect } from 'vitest';
import { currentCycle } from './wellbeing-cycle.js';
describe('wellbeing months in Colombia', () => {
  const config = {
    months: 2,
    startDate: new Date('2026-12-01T05:00:00Z'),
    endDate: new Date('2027-06-01T04:59:59Z'),
  };
  it('starts a fresh cycle at midnight in Colombia across years', () => {
    expect(currentCycle(config, new Date('2027-02-01T04:59:59Z'))).toBe(1);
    expect(currentCycle(config, new Date('2027-02-01T05:00:00Z'))).toBe(2);
  });
  it('excludes dates outside the term', () => {
    expect(currentCycle(config, new Date('2027-06-01T05:00:00Z'))).toBeNull();
  });
});
