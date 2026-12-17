import { describe, it, expect } from 'vitest';

import { updateBeneficiaryStatusSchema } from './update-beneficiary-status.schema.js';

describe('UpdateBeneficiaryStatusSchema', () => {
  const validData = {
    status: 'SUSPENDED',
    reason: 'Academic suspension',
    effectiveDate: '2026-12-11',
  };

  it('should accept valid status change data', () => {
    expect(updateBeneficiaryStatusSchema.safeParse(validData).success).toBe(
      true,
    );
  });

  it('should reject an unknown status', () => {
    expect(
      updateBeneficiaryStatusSchema.safeParse({
        ...validData,
        status: 'UNKNOWN',
      }).success,
    ).toBe(false);
  });

  it('should reject an empty reason', () => {
    expect(
      updateBeneficiaryStatusSchema.safeParse({
        ...validData,
        reason: '   ',
      }).success,
    ).toBe(false);
  });

  it('should reject invalid dates', () => {
    expect(
      updateBeneficiaryStatusSchema.safeParse({
        ...validData,
        effectiveDate: '2026-02-30',
      }).success,
    ).toBe(false);
  });

  it('should reject missing reasons', () => {
    expect(
      updateBeneficiaryStatusSchema.safeParse({
        ...validData,
        reason: undefined,
      }).success,
    ).toBe(false);
  });

  it('should reject unknown properties', () => {
    expect(
      updateBeneficiaryStatusSchema.safeParse({
        ...validData,
        role: 'ADMIN',
      }).success,
    ).toBe(false);
  });
});
