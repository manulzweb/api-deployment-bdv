import { Injectable, NotImplementedException } from '@nestjs/common';
import type { Beneficiary } from '../beneficiaries.types.js';
import { BeneficiaryDao, type BeneficiaryRows } from './beneficiary.dao.js';

/**
 * Bound until the shared infrastructure can reach the schema of each IES
 * (tenant Prisma client and tenant-aware transactions). It answers 501
 * instead of keeping beneficiaries in memory, so no record is ever faked.
 */
@Injectable()
export class PendingBeneficiaryDao extends BeneficiaryDao {
  create(): Promise<Beneficiary> {
    return this.unavailable();
  }

  findById(): Promise<Beneficiary | null> {
    return this.unavailable();
  }

  isDocumentNumberRegistered(): Promise<boolean> {
    return this.unavailable();
  }

  findAll(): Promise<BeneficiaryRows> {
    return this.unavailable();
  }

  update(): Promise<Beneficiary> {
    return this.unavailable();
  }

  changeStatus(): Promise<Beneficiary> {
    return this.unavailable();
  }

  private unavailable(): never {
    throw new NotImplementedException(
      'Beneficiary persistence is not implemented yet.',
    );
  }
}
