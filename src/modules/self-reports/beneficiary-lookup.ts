import { Injectable, NotImplementedException } from '@nestjs/common';
import type { SelfReportBeneficiary } from './self-reports.types.js';

/** Reads the beneficiary behind a STUDENT account (owned by HU-06). */
export abstract class SelfReportBeneficiaryLookup {
  /** The beneficiary `beneficiaryId` in the schema of `iesId`, or null. */
  abstract find(
    iesId: string,
    beneficiaryId: string,
  ): Promise<SelfReportBeneficiary | null>;
}

/** Bound until the beneficiaries module offers a lookup: answers 501. */
@Injectable()
export class PendingSelfReportBeneficiaryLookup extends SelfReportBeneficiaryLookup {
  find(): Promise<SelfReportBeneficiary | null> {
    return Promise.reject(
      new NotImplementedException('Beneficiary lookup is not available yet.'),
    );
  }
}
