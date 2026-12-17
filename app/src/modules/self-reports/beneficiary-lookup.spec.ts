import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { studentUser } from '../../../test/fixtures/self-reports.js';
import { BeneficiaryStatus } from '../../common/enums/index.js';
import type { BeneficiariesService } from '../beneficiaries/beneficiaries.service.js';
import { BeneficiariesServiceLookup } from './beneficiary-lookup.js';

const student = studentUser('b1', 'ies-a');

/** SYNTHETIC beneficiary as HU-06 returns it. */
const beneficiary = {
  id: 'b1',
  iesId: 'ies-a',
  fullName: 'Synthetic Student',
  documentNumber: 'SR-UNIT-1',
  email: 'b1@example.com',
  phone: '3000000000',
  originSchool: 'Synthetic School',
  programId: 'program-a',
  currentSemester: 1,
  admissionDate: '2027-01-20',
  cohortYear: 2027,
  status: BeneficiaryStatus.ACTIVE,
  createdAt: new Date('2027-01-20T00:00:00.000Z'),
  updatedAt: new Date('2027-01-20T00:00:00.000Z'),
};

function lookupOver(findOne: BeneficiariesService['findOne']) {
  // Only findOne is used; the double does not need the rest of the service.
  const service = { findOne } as unknown as BeneficiariesService;
  return new BeneficiariesServiceLookup(service);
}

describe('BeneficiariesServiceLookup', () => {
  it('asks HU-06 with the session user and keeps only id, IES and status', async () => {
    const findOne = vi.fn().mockResolvedValue(beneficiary);

    await expect(lookupOver(findOne).find(student, 'b1')).resolves.toEqual({
      id: 'b1',
      iesId: 'ies-a',
      status: BeneficiaryStatus.ACTIVE,
    });
    expect(findOne).toHaveBeenCalledWith('b1', student);
  });

  it('answers null when HU-06 answers 404 (missing or outside the scope)', async () => {
    const findOne = vi.fn().mockRejectedValue(new NotFoundException());

    await expect(lookupOver(findOne).find(student, 'b1')).resolves.toBeNull();
  });

  it('lets any other failure through', async () => {
    const findOne = vi.fn().mockRejectedValue(new Error('connection lost'));

    await expect(lookupOver(findOne).find(student, 'b1')).rejects.toThrow(
      'connection lost',
    );
  });
});
