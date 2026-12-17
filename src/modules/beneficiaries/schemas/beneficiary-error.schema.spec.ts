import { describe, it, expect } from 'vitest';

import {
  beneficiaryValidationErrorSchema,
  httpErrorSchema,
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

describe('HttpErrorSchema', () => {
  it('should accept a standard NestJS HTTP error', () => {
    expect(
      httpErrorSchema.safeParse({
        message: 'The request failed.',
        error: 'Conflict',
        statusCode: 409,
      }).success,
    ).toBe(true);
  });

  it('should reject a non-numeric status code', () => {
    expect(
      httpErrorSchema.safeParse({
        message: 'The request failed.',
        error: 'Conflict',
        statusCode: '409',
      }).success,
    ).toBe(false);
  });
});
