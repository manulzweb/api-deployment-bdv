import { describe, it, expect } from 'vitest';

import { beneficiaryListResponseSchema } from './beneficiary-list-response.schema.js';

describe('BeneficiaryListResponseSchema', () => {
  const validResponse = {
    data: [],
    meta: {
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
      hasNext: false,
      hasPrev: false,
    },
  };

  it('should accept an empty paginated response', () => {
    expect(beneficiaryListResponseSchema.safeParse(validResponse).success).toBe(
      true,
    );
  });

  it('should reject a missing meta', () => {
    expect(
      beneficiaryListResponseSchema.safeParse({
        data: [],
      }).success,
    ).toBe(false);
  });

  it('should reject negative totals', () => {
    expect(
      beneficiaryListResponseSchema.safeParse({
        ...validResponse,
        meta: {
          ...validResponse.meta,
          total: -1,
        },
      }).success,
    ).toBe(false);
  });

  it('should reject invalid beneficiary records', () => {
    expect(
      beneficiaryListResponseSchema.safeParse({
        ...validResponse,
        data: [{}],
      }).success,
    ).toBe(false);
  });
});
