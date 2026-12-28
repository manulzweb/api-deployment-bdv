import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { ScopeService } from '../../auth/index.js';
import type { Beneficiary } from '../beneficiaries.types.js';
import {
  BeneficiaryDao,
  type BeneficiaryFilter,
} from '../dao/beneficiary.dao.js';

/** Which beneficiaries a user reaches: outside the scope the answer is 404. */
@Injectable()
export class BeneficiaryAccessService {
  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly scope: ScopeService,
  ) {}

  /** Answers 404 when it does not exist or is outside the user's scope. */
  async get(
    id: string,
    user: AuthUser,
    tx?: Transaction,
  ): Promise<Beneficiary> {
    const beneficiary = await this.beneficiaryDao.findById(id, tx);
    return this.assertAccessible(id, beneficiary, user);
  }

  /** Like {@link get}, but locks the row until `tx` ends. */
  async getForUpdate(
    id: string,
    user: AuthUser,
    tx: Transaction,
  ): Promise<Beneficiary> {
    const beneficiary = await this.beneficiaryDao.findByIdForUpdate(id, tx);
    return this.assertAccessible(id, beneficiary, user);
  }

  assertIesAccess(user: AuthUser, iesId: string): Promise<void> {
    return this.scope.assertIesAccess(user, iesId);
  }

  /** Intersects the client filters with the scope of the shared policy. */
  restrictFilter(
    filters: BeneficiaryFilter,
    user: AuthUser,
  ): BeneficiaryFilter | null {
    const { iesId, studentId } = this.scope.filterFor(user);
    if (studentId !== undefined) return null;
    if (iesId === undefined) return filters;
    if (filters.iesId !== undefined && filters.iesId !== iesId) return null;
    return { ...filters, iesId };
  }

  private async assertAccessible(
    id: string,
    beneficiary: Beneficiary | null,
    user: AuthUser,
  ): Promise<Beneficiary> {
    if (!beneficiary) {
      throw new NotFoundException(`Beneficiary "${id}" does not exist.`);
    }

    await this.scope.assertStudentAccess(user, beneficiary);
    return beneficiary;
  }
}
