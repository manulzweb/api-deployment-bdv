import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import { toPage } from '../../common/utils/to-page.js';
import type { Beneficiary } from './beneficiaries.types.js';
import { BeneficiaryDao } from './dao/beneficiary.dao.js';
import type { BeneficiaryQueryDto } from './dto/beneficiary-query.dto.js';
import { BeneficiaryAccessService } from './services/beneficiary-access.service.js';

/** Reads the beneficiaries within the scope of the user (HU-06). */
@Injectable()
export class BeneficiariesService {
  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly access: BeneficiaryAccessService,
  ) {}

  /** Lists the beneficiaries of the user's scope; client filters only narrow it. */
  async findAll(
    { page, limit, ...filters }: BeneficiaryQueryDto,
    user: AuthUser,
  ): Promise<Page<Beneficiary>> {
    const scoped = this.access.restrictFilter(filters, user);
    if (!scoped) return toPage([], 0, { page, limit });

    const { data, total } = await this.beneficiaryDao.findAll(scoped, {
      page,
      limit,
    });
    return toPage(data, total, { page, limit });
  }

  async findOne(id: string, user: AuthUser): Promise<Beneficiary> {
    return this.access.get(id, user);
  }
}
