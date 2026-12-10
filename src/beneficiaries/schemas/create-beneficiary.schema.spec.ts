import { describe, it, expect } from 'vitest';
import { createBeneficiarySchema } from './create-beneficiary.schema.js';

describe('CreateBeneficiarySchema', () => {
  const validBeneficiary = {
    fullName: 'Estudiante de prueba',
    documentNumber: '1000000001',
    email: 'estudiante@example.com',
    phone: '3001234567',
    originSchool: 'Colegio de prueba',
    iesId: 'ies-example-id',
    programId: 'program-example-id',
    currentSemester: 1,
    admissionDate: '2026-08-01',
    cohortYear: 2026,
  };

  it('should accept valid beneficiary data', () => {
    const result = createBeneficiarySchema.safeParse(validBeneficiary);

    expect(result.success).toBe(true);
  });

  it('should reject an invalid email', () => {
    const result = createBeneficiarySchema.safeParse({
      ...validBeneficiary,
      email: 'invalid-email',
    });

    expect(result.success).toBe(false);
  });

  it('should reject an empty name', () => {
    const result = createBeneficiarySchema.safeParse({
      ...validBeneficiary,
      fullName: '',
    });

    expect(result.success).toBe(false);
  });

  it('should reject a negative semester', () => {
    const result = createBeneficiarySchema.safeParse({
      ...validBeneficiary,
      currentSemester: -1,
    });

    expect(result.success).toBe(false);
  });

  it('should reject a decimal semester', () => {
    const result = createBeneficiarySchema.safeParse({
      ...validBeneficiary,
      currentSemester: 2.5,
    });

    expect(result.success).toBe(false);
  });

  it('should reject a semester sent as a string', () => {
    const result = createBeneficiarySchema.safeParse({
      ...validBeneficiary,
      currentSemester: '1',
    });

    expect(result.success).toBe(false);
  });

  it('should reject an invalid admission date', () => {
    const result = createBeneficiarySchema.safeParse({
      ...validBeneficiary,
      admissionDate: '2026-02-30',
    });

    expect(result.success).toBe(false);
  });

  it('should reject an invalid phone number', () => {
    const result = createBeneficiarySchema.safeParse({
      ...validBeneficiary,
      phone: 'invalid-phone',
    });

    expect(result.success).toBe(false);
  });

  it('should reject a missing document number', () => {
    const result = createBeneficiarySchema.safeParse({
      ...validBeneficiary,
      documentNumber: undefined,
    });

    expect(result.success).toBe(false);
  });

  it('should reject unauthorized properties', () => {
    const result = createBeneficiarySchema.safeParse({
      ...validBeneficiary,
      role: 'ADMIN',
    });

    expect(result.success).toBe(false);
  });

  it('should trim unnecessary spaces from the name', () => {
    const result = createBeneficiarySchema.parse({
      ...validBeneficiary,
      fullName: '  Estudiante de prueba  ',
    });

    expect(result.fullName).toBe('Estudiante de prueba');
  });
});
