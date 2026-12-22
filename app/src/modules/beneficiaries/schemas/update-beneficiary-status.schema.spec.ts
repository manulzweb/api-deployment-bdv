import { describe, it, expect } from 'vitest';

import { updateBeneficiaryStatusSchema } from './update-beneficiary-status.schema.js';

describe('UpdateBeneficiaryStatusSchema', () => {
  const validData = {
    status: 'SUSPENDED',
    cause: 'SUSPENSION',
    reason: 'Academic suspension',
    effectiveDate: '2026-12-11',
  };

  it('should accept valid status change data', () => {
    expect(updateBeneficiaryStatusSchema.safeParse(validData).success).toBe(
      true,
    );
  });

  it('should accept ACTIVE without a cause', () => {
    expect(
      updateBeneficiaryStatusSchema.safeParse({
        ...validData,
        status: 'ACTIVE',
        cause: undefined,
      }).success,
    ).toBe(true);
  });

  it.each([
    ['SUSPENDED', undefined],
    ['WITHDRAWN', undefined],
    ['GRADUATED', undefined],
    ['ACTIVE', 'SUSPENSION'],
    ['SUSPENDED', 'BENEFIT_LOSS'],
    ['WITHDRAWN', 'DEFERRAL'],
    ['GRADUATED', 'WITHDRAWAL'],
  ])('should reject %s with the cause %s', (status, cause) => {
    const result = updateBeneficiaryStatusSchema.safeParse({
      ...validData,
      status,
      cause,
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['cause']);
  });

  it('should reject an unknown cause', () => {
    expect(
      updateBeneficiaryStatusSchema.safeParse({ ...validData, cause: 'OTHER' })
        .success,
    ).toBe(false);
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
