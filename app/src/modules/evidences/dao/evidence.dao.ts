import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { Evidence } from '../evidences.types.js';

/** A new evidence: the review fields start empty and the version at 1. */
export type NewEvidence = Omit<Evidence, 'version' | 'status' | 'uploadedAt'>;

export interface EvidenceFilter {
  iesId: string;
  beneficiaryId: string;
  periodId?: string;
}

/** Evidences stored in the schema of their IES. */
export abstract class EvidenceDao {
  abstract review(
    iesId: string,
    id: string,
    beneficiaryId: string,
    status: 'ACCEPTED' | 'REJECTED',
    comment: string | null,
    userId: string,
    tx: Transaction,
  ): Promise<Evidence | null>;
  /**
   * Inserts the evidence inside a transaction on the schema of its IES. A
   * student may add files to a plan in fewer statuses than the staff.
   */
  abstract create(
    data: NewEvidence,
    tx: Transaction,
    byStudent?: boolean,
  ): Promise<Evidence>;
  abstract findById(iesId: string, id: string): Promise<Evidence | null>;
  /** One page of the evidences of a beneficiary, the newest first. */
  abstract findAll(
    filter: EvidenceFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<Evidence>>;
}
