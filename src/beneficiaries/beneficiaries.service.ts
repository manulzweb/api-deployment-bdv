import { Injectable, NotImplementedException } from '@nestjs/common';

import type { CreateBeneficiaryDto } from './dto/create-beneficiary.dto.js';

@Injectable()
export class BeneficiariesService {
  create(dto: CreateBeneficiaryDto) {
    void dto;

    throw new NotImplementedException(
      'Beneficiary persistence is not implemented yet.',
    );
  }
}
