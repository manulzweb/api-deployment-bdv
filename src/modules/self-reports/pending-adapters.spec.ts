import { NotImplementedException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { PendingSelfReportBeneficiaryLookup } from './beneficiary-lookup.js';
import { PendingSelfReportTrendCalculator } from './trend-calculator.js';

describe('pending adapters', () => {
  it('the beneficiary lookup answers 501', async () => {
    await expect(
      new PendingSelfReportBeneficiaryLookup().find(),
    ).rejects.toThrow(NotImplementedException);
  });

  it('the trend calculator answers 501 instead of inventing a trend', () => {
    expect(() => new PendingSelfReportTrendCalculator().calculate()).toThrow(
      NotImplementedException,
    );
  });
});
