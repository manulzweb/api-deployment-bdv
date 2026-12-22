import { BeneficiaryStatus } from '../../src/common/enums/index.js';
import type { Beneficiary } from '../../src/modules/beneficiaries/beneficiaries.types.js';
import type { CreateBeneficiaryDto } from '../../src/modules/beneficiaries/dto/create-beneficiary.dto.js';

/**
 * Syntactically valid synthetic address of exactly `length` characters
 * (64-character local part, labels of at most 63), for boundary tests.
 */
export const emailOfLength = (length: number): string => {
  const domain = `${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(length - 197)}.com`;
  return `${'a'.repeat(64)}@${domain}`;
};

/** Synthetic registration data: no real person is described here. */
export const buildCreateBeneficiaryDto = (
  overrides: Partial<CreateBeneficiaryDto> = {},
): CreateBeneficiaryDto => ({
  fullName: 'Test Student',
  documentNumber: '1000000001',
  email: 'student@example.com',
  phone: '3001234567',
  originSchool: 'Test School',
  iesId: 'ies-a',
  programId: 'program-a',
  currentSemester: 1,
  admissionDate: '2026-08-01',
  cohortYear: 2026,
  ...overrides,
});

/** Synthetic stored beneficiary. */
export const buildBeneficiary = (
  overrides: Partial<Beneficiary> = {},
): Beneficiary => ({
  ...buildCreateBeneficiaryDto(),
  id: 'beneficiary-1',
  status: BeneficiaryStatus.ACTIVE,
  statusCause: null,
  createdAt: new Date('2026-08-01T15:30:00.000Z'),
  updatedAt: new Date('2026-08-02T10:00:00.000Z'),
  ...overrides,
});
