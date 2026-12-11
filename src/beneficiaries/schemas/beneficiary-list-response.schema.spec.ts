import { describe, it, expect } from 'vitest';

import { beneficiaryListResponseSchema } from './beneficiary-list-response.schema.js';

describe('BeneficiaryListResponseSchema', () => {
  const validResponse = {
    data: [],
    pagination: {
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    },
  };

  it('should accept an empty paginated response', () => {
    expect(beneficiaryListResponseSchema.safeParse(validResponse).success).toBe(
      true,
    );
  });

  it('should reject missing pagination', () => {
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
        pagination: {
          ...validResponse.pagination,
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
