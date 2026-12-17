import { describe, expect, it } from 'vitest';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { isEligibleToSubmit } from './self-report-eligibility.js';

// PROVISIONAL rule: only ACTIVE until the functional decision is made.
describe('isEligibleToSubmit (provisional)', () => {
  it('accepts ACTIVE', () => {
    expect(isEligibleToSubmit(BeneficiaryStatus.ACTIVE)).toBe(true);
  });

  it.each(
    Object.values(BeneficiaryStatus).filter(
      (status) => status !== BeneficiaryStatus.ACTIVE,
    ),
  )('rejects %s', (status) => {
    expect(isEligibleToSubmit(status)).toBe(false);
  });
});
