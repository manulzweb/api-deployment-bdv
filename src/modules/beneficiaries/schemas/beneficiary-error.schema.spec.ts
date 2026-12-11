import { describe, it, expect } from 'vitest';

import {
  beneficiaryValidationErrorSchema,
  beneficiaryNotImplementedErrorSchema,
} from './beneficiary-error.schema.js';

describe('BeneficiaryValidationErrorSchema', () => {
  const validError = {
    message: ['fullName: Required field', 'email: Invalid email address'],
    error: 'Bad Request',
    statusCode: 400,
  };

  it('should accept a valid validation error', () => {
    const result = beneficiaryValidationErrorSchema.safeParse(validError);

    expect(result.success).toBe(true);
  });

  it('should reject a string instead of an array', () => {
    const result = beneficiaryValidationErrorSchema.safeParse({
      ...validError,
      message: 'Invalid data',
    });

    expect(result.success).toBe(false);
  });

  it('should reject an empty message array', () => {
    const result = beneficiaryValidationErrorSchema.safeParse({
      ...validError,
      message: [],
    });

    expect(result.success).toBe(false);
  });

  it('should reject an incorrect status code', () => {
    const result = beneficiaryValidationErrorSchema.safeParse({
      ...validError,
      statusCode: 500,
    });

    expect(result.success).toBe(false);
  });

  it('should reject an incorrect error type', () => {
    const result = beneficiaryValidationErrorSchema.safeParse({
      ...validError,
      error: 'Internal Server Error',
    });

    expect(result.success).toBe(false);
  });
});

describe('BeneficiaryNotImplementedErrorSchema', () => {
  const validError = {
    message: 'Beneficiary persistence is not implemented yet.',
    error: 'Not Implemented',
    statusCode: 501,
  };

  it('should accept a valid not implemented error', () => {
    const result = beneficiaryNotImplementedErrorSchema.safeParse(validError);

    expect(result.success).toBe(true);
  });

  it('should reject an incorrect status code', () => {
    const result = beneficiaryNotImplementedErrorSchema.safeParse({
      ...validError,
      statusCode: 400,
    });

    expect(result.success).toBe(false);
  });

  it('should reject an invalid message type', () => {
    const result = beneficiaryNotImplementedErrorSchema.safeParse({
      ...validError,
      message: ['Not implemented'],
    });

    expect(result.success).toBe(false);
  });
});
