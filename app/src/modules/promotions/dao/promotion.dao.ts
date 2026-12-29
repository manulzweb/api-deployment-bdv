import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { PromotionResult } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  EvaluatedPromotionRule,
  Promotion,
  PromotionItem,
} from '../promotions.types.js';

export interface CreatePromotionData {
  beneficiaryId: string;
  periodId: string;
  trackingRecordId: string | null;
  previousSemester: number;
  newSemester: number;
  result: PromotionResult;
  evaluatedRules: EvaluatedPromotionRule[];
  notes: string | null;
  registeredById: string;
  approvedById: string | null;
}

export interface PromotionFilter {
  iesId?: string;
  periodId?: string;
  programId?: string;
  beneficiaryId?: string;
  result?: PromotionResult;
  search?: string;
}

/** Persistence contract for executed promotions, across IES schemas. */
export abstract class PromotionDao {
  abstract createPromotionInIes(
    iesId: string,
    data: CreatePromotionData,
    tx: Transaction,
  ): Promise<Promotion>;

  abstract findPromotionByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<Promotion | null>;

  abstract findPromotionById(id: string): Promise<PromotionItem | null>;

  abstract findPromotionsConsolidated(
    filter: PromotionFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<PromotionItem>>;
}
