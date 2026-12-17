import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import { BeneficiariesService } from '../beneficiaries/beneficiaries.service.js';
import type { SelfReportBeneficiary } from './self-reports.types.js';

/** Reads the beneficiary behind a STUDENT account (owned by HU-06). */
export abstract class SelfReportBeneficiaryLookup {
  /**
   * The beneficiary `beneficiaryId` as `user` may see it, or null when it
   * does not exist or is outside the user's scope.
   */
  abstract find(
    user: AuthUser,
    beneficiaryId: string,
  ): Promise<SelfReportBeneficiary | null>;
}

/**
 * Reads through the public service of HU-06, which resolves the IES from the
 * beneficiary index and applies the shared scope policy again. Only the
 * fields the self-reports need leave this adapter: no name, document or
 * contact data.
 */
@Injectable()
export class BeneficiariesServiceLookup extends SelfReportBeneficiaryLookup {
  constructor(private readonly beneficiaries: BeneficiariesService) {
    super();
  }

  async find(
    user: AuthUser,
    beneficiaryId: string,
  ): Promise<SelfReportBeneficiary | null> {
    try {
      const { id, iesId, status } = await this.beneficiaries.findOne(
        beneficiaryId,
        user,
      );
      return { id, iesId, status };
    } catch (error) {
      // HU-06 answers 404 for a missing record and for one outside the scope.
      if (error instanceof NotFoundException) return null;
      throw error;
    }
  }
}
