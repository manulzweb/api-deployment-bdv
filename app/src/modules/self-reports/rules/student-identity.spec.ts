import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { isOwnReport, studentIdentityOf } from './student-identity.js';

describe('studentIdentityOf', () => {
  it('takes the beneficiary and the IES of the scope', () => {
    expect(
      studentIdentityOf({ type: 'STUDENT', studentId: 'b1', iesId: 'ies-a' }),
    ).toEqual({ beneficiaryId: 'b1', iesId: 'ies-a' });
  });

  it('answers 409 when the account has no IES', () => {
    expect(() =>
      studentIdentityOf({ type: 'STUDENT', studentId: 'b1', iesId: null }),
    ).toThrow(ConflictException);
  });
});

describe('isOwnReport', () => {
  const student = { beneficiaryId: 'b1', iesId: 'ies-a' };

  it.each([
    ['the same beneficiary in the same IES', 'b1', 'ies-a', true],
    ['the same beneficiary id in another IES', 'b1', 'ies-b', false],
    ['another beneficiary in the same IES', 'b2', 'ies-a', false],
  ])('%s → %s', (_case, beneficiaryId, iesId, expected) => {
    expect(isOwnReport(student, { beneficiaryId, iesId })).toBe(expected);
  });
});
