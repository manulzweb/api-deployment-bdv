import { describe, it, expect } from 'vitest';

import { beneficiaryQuerySchema } from './beneficiary-query.schema.js';

describe('BeneficiaryQuerySchema', () => {
  it('should apply default pagination', () => {
    const result = beneficiaryQuerySchema.parse({});

    expect(result.page).toBe(1);
    expect(result.limit).toBe(20);
  });

  it('searches active beneficiaries without an implicit sex filter', () => {
    const query = beneficiaryQuerySchema.parse({
      search: 'est',
      status: 'ACTIVE',
    });
    expect(query.sex).toBeUndefined();
  });

  it.each(['MALE', 'FEMALE', 'OTHER', 'NOT_REPORTED'])(
    'preserves the explicit sex filter %s',
    (sex) => {
      expect(beneficiaryQuerySchema.parse({ sex }).sex).toBe(sex);
    },
  );

  it('should transform pagination values', () => {
    const result = beneficiaryQuerySchema.parse({
      page: '2',
      limit: '30',
    });

    expect(result.page).toBe(2);
    expect(result.limit).toBe(30);
  });

  it.each(['0', '-1', 'abc', '1.5'])(
    'should reject invalid page %s',
    (page) => {
      expect(beneficiaryQuerySchema.safeParse({ page }).success).toBe(false);
    },
  );

  it('should reject excessive page sizes', () => {
    expect(
      beneficiaryQuerySchema.safeParse({
        limit: '101',
      }).success,
    ).toBe(false);
  });

  it('should accept a valid status', () => {
    expect(
      beneficiaryQuerySchema.safeParse({
        status: 'ACTIVE',
      }).success,
    ).toBe(true);
  });

  it('should reject an invalid status', () => {
    expect(
      beneficiaryQuerySchema.safeParse({
        status: 'UNKNOWN',
      }).success,
    ).toBe(false);
  });

  it('should reject unknown filters', () => {
    expect(
      beneficiaryQuerySchema.safeParse({
        role: 'ADMIN',
      }).success,
    ).toBe(false);
  });

  it('should normalize search values', () => {
    const result = beneficiaryQuerySchema.parse({
      search: '  Test Student  ',
    });

    expect(result.search).toBe('Test Student');
  });
});
