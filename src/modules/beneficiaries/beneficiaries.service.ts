import { Injectable, NotImplementedException } from '@nestjs/common';

import type { CreateBeneficiaryDto } from './dto/create-beneficiary.dto.js';
import type { UpdateBeneficiaryDto } from './dto/update-beneficiary.dto.js';
import type { BeneficiaryIdDto } from './dto/beneficiary-id.dto.js';
import type { BeneficiaryQueryDto } from './dto/beneficiary-query.dto.js';
import type { UpdateBeneficiaryStatusDto } from './dto/update-beneficiary-status.dto.js';

@Injectable()
export class BeneficiariesService {
  create(_dto: CreateBeneficiaryDto) {
    return this.persistenceNotImplemented();
  }

  findAll(_query: BeneficiaryQueryDto) {
    return this.persistenceNotImplemented();
  }

  findOne(_id: BeneficiaryIdDto) {
    return this.persistenceNotImplemented();
  }

  update(_id: BeneficiaryIdDto, _dto: UpdateBeneficiaryDto) {
    return this.persistenceNotImplemented();
  }

  updateStatus(_id: BeneficiaryIdDto, _dto: UpdateBeneficiaryStatusDto) {
    return this.persistenceNotImplemented();
  }

  private persistenceNotImplemented(): never {
    throw new NotImplementedException(
      'Beneficiary persistence is not implemented yet.',
    );
  }
}
