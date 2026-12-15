import { NotImplementedException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { PendingSelfReportTrendCalculator } from './trend-calculator.js';

describe('PendingSelfReportTrendCalculator', () => {
  it('answers 501 instead of inventing a trend', () => {
    expect(() => new PendingSelfReportTrendCalculator().calculate()).toThrow(
      NotImplementedException,
    );
  });
});
