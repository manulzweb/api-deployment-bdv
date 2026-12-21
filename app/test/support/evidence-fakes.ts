import type { PageRows } from '../../src/common/dto/page.js';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import { EvidenceStatus } from '../../src/common/enums/index.js';
import type { Transaction } from '../../src/common/ports/transaction-runner.js';
import {
  EvidenceDao,
  type EvidenceFilter,
  type NewEvidence,
} from '../../src/modules/evidences/dao/evidence.dao.js';
import type { Evidence } from '../../src/modules/evidences/evidences.types.js';

/** Evidences kept in a map, with the transaction of each insert. */
export class InMemoryEvidenceDao extends EvidenceDao {
  async review(
    iesId: string,
    id: string,
    beneficiaryId: string,
    status: 'ACCEPTED' | 'REJECTED',
    comment: string | null,
    userId: string,
    _tx: Transaction,
  ): Promise<Evidence | null> {
    const row = this.rows.get(id);
    if (
      !row ||
      row.iesId !== iesId ||
      row.beneficiaryId !== beneficiaryId ||
      row.status !== EvidenceStatus.PENDING
    )
      return null;
    const next = {
      ...row,
      status: status as EvidenceStatus,
      reviewComment: comment,
      reviewedById: userId,
      reviewedAt: new Date(),
    };
    this.rows.set(id, next);
    return next;
  }
  readonly rows = new Map<string, Evidence>();
  readonly transactions: Transaction[] = [];
  failWith: Error | null = null;

  async create(data: NewEvidence, tx: Transaction): Promise<Evidence> {
    if (this.failWith) throw this.failWith;
    this.transactions.push(tx);
    const evidence: Evidence = {
      ...data,
      version: 1,
      status: EvidenceStatus.PENDING,
      uploadedAt: new Date(),
    };
    this.rows.set(evidence.id, evidence);
    return evidence;
  }

  async findById(iesId: string, id: string): Promise<Evidence | null> {
    const evidence = this.rows.get(id);
    return evidence?.iesId === iesId ? evidence : null;
  }

  async findAll(
    { iesId, beneficiaryId, periodId }: EvidenceFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<Evidence>> {
    const matches = [...this.rows.values()]
      .filter((evidence) => evidence.iesId === iesId)
      .filter((evidence) => evidence.beneficiaryId === beneficiaryId)
      .filter((evidence) => !periodId || evidence.periodId === periodId)
      .reverse();
    return {
      data: matches.slice((page - 1) * limit, page * limit),
      total: matches.length,
    };
  }
}
