import { describe, it, expect } from 'vitest';
import { beneficiaryResponseSchema } from './beneficiary-response.schema.js';

describe('BeneficiaryResponseSchema', () => {
  const validResponse = {
    id: 'beneficiary-example-id',
    fullName: 'Test Student',
    documentNumber: '1000000001',
    email: 'student@example.com',
    phone: '3001234567',
    originSchool: 'Test School',
    iesId: 'ies-example-id',
    programId: 'program-example-id',
    currentSemester: 1,
    admissionDate: '2026-08-01',
    cohortYear: 2026,
    status: 'ACTIVE',
    statusCause: null,
    createdAt: '2026-12-10T15:00:00.000Z',
    updatedAt: '2026-12-10T15:00:00.000Z',
  };

  it('should accept a valid beneficiary response', () => {
    const result = beneficiaryResponseSchema.safeParse(validResponse);

    expect(result.success).toBe(true);
  });

  it('should reject a missing beneficiary id', () => {
    const result = beneficiaryResponseSchema.safeParse({
      ...validResponse,
      id: undefined,
    });

    expect(result.success).toBe(false);
  });

  it('should reject an invalid beneficiary status', () => {
    const result = beneficiaryResponseSchema.safeParse({
      ...validResponse,
      status: 'UNKNOWN',
    });

    expect(result.success).toBe(false);
  });

  it('should reject an invalid creation date', () => {
    const result = beneficiaryResponseSchema.safeParse({
      ...validResponse,
      createdAt: 'invalid-date',
    });

    expect(result.success).toBe(false);
  });

  it('should reject an invalid update date', () => {
    const result = beneficiaryResponseSchema.safeParse({
      ...validResponse,
      updatedAt: 'invalid-date',
    });

    expect(result.success).toBe(false);
  });

  it('should reject unexpected sensitive properties', () => {
    const result = beneficiaryResponseSchema.safeParse({
      ...validResponse,
      password: 'test-password',
    });

    expect(result.success).toBe(false);
  });

  it.each([
    ['ACTIVE', null],
    ['SUSPENDED', 'DEFERRAL'],
    ['WITHDRAWN', 'BENEFIT_LOSS'],
    ['GRADUATED', 'CONDONATION'],
  ])('should accept the status %s with cause %s', (status, statusCause) => {
    const result = beneficiaryResponseSchema.safeParse({
      ...validResponse,
      status,
      statusCause,
    });

    expect(result.success).toBe(true);
  });
});
