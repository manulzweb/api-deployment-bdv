import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import { BeneficiariesService } from '../beneficiaries/beneficiaries.service.js';

/** The part of a beneficiary the evidences need. */
export interface EvidenceOwner {
  id: string;
  iesId: string;
  /** Names the folder of the student. */
  documentNumber: string;
}

/** Finds a beneficiary within the user's scope, or answers 404. */
export abstract class BeneficiaryDirectory {
  abstract findAccessible(id: string, user: AuthUser): Promise<EvidenceOwner>;
}

/** Reads the beneficiary through the public service of HU-06. */
@Injectable()
export class BeneficiariesServiceDirectory extends BeneficiaryDirectory {
  constructor(private readonly beneficiaries: BeneficiariesService) {
    super();
  }

  async findAccessible(id: string, user: AuthUser): Promise<EvidenceOwner> {
    const { iesId, documentNumber } = await this.beneficiaries.findOne(
      id,
      user,
    );
    return { id, iesId, documentNumber };
  }
}
