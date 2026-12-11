import { describe, it, expect } from 'vitest';

import { beneficiaryIdSchema } from './beneficiary-id.schema.js';

describe('BeneficiaryIdSchema', () => {
  it('should accept a valid identifier', () => {
    expect(beneficiaryIdSchema.safeParse('beneficiary-1').success).toBe(true);
  });

  it('should reject an empty identifier', () => {
    expect(beneficiaryIdSchema.safeParse('').success).toBe(false);
  });

  it('should reject whitespace-only identifiers', () => {
    expect(beneficiaryIdSchema.safeParse('   ').success).toBe(false);
  });

  it('should reject surrounding whitespace', () => {
    expect(beneficiaryIdSchema.safeParse('  beneficiary-1  ').success).toBe(
      false,
    );
  });

  it('should reject numeric values', () => {
    expect(beneficiaryIdSchema.safeParse(123).success).toBe(false);
  });
});
