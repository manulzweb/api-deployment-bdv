import { describe, it, expect } from 'vitest';

import { emailOfLength } from '../../../../test/fixtures/beneficiaries.js';
import { updateBeneficiarySchema } from './update-beneficiary.schema.js';

describe('UpdateBeneficiarySchema', () => {
  it('should accept a single editable field', () => {
    expect(
      updateBeneficiarySchema.safeParse({
        phone: '3001234567',
      }).success,
    ).toBe(true);
  });

  it('should accept multiple editable fields', () => {
    expect(
      updateBeneficiarySchema.safeParse({
        fullName: 'Test Student',
        email: 'student@example.com',
      }).success,
    ).toBe(true);
  });

  it('should reject an empty object', () => {
    expect(updateBeneficiarySchema.safeParse({}).success).toBe(false);
  });

  it('should accept an email of 254 characters and reject one of 255', () => {
    expect(
      updateBeneficiarySchema.safeParse({ email: emailOfLength(254) }).success,
    ).toBe(true);
    expect(
      updateBeneficiarySchema.safeParse({ email: emailOfLength(255) }).success,
    ).toBe(false);
  });

  it('should reject an invalid email', () => {
    expect(
      updateBeneficiarySchema.safeParse({
        email: 'invalid-email',
      }).success,
    ).toBe(false);
  });

  it('should reject a semester update without an audit reason', () => {
    expect(
      updateBeneficiarySchema.safeParse({
        currentSemester: 5,
      }).success,
    ).toBe(false);
  });

  it('should reject a status update', () => {
    expect(
      updateBeneficiarySchema.safeParse({
        status: 'SUSPENDED',
      }).success,
    ).toBe(false);
  });

  it('should reject an id update', () => {
    expect(
      updateBeneficiarySchema.safeParse({
        id: 'another-id',
      }).success,
    ).toBe(false);
  });

  it('should reject an empty name', () => {
    expect(
      updateBeneficiarySchema.safeParse({
        fullName: '   ',
      }).success,
    ).toBe(false);
  });

  it('should normalize the full name', () => {
    const result = updateBeneficiarySchema.parse({
      fullName: '  Test Student  ',
    });

    expect(result.fullName).toBe('Test Student');
  });

  it('should reject null values', () => {
    expect(
      updateBeneficiarySchema.safeParse({
        email: null,
      }).success,
    ).toBe(false);
  });

  it('should reject forbidden properties', () => {
    expect(
      updateBeneficiarySchema.safeParse({
        phone: '3001234567',
        currentSemester: 3,
      }).success,
    ).toBe(false);
  });
});
