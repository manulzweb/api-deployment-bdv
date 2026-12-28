import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { PromotionExceptionStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  PromotionException,
  PromotionExceptionItem,
} from '../promotions.types.js';

export interface CreatePromotionExceptionData {
  evaluationId: string;
  beneficiaryId: string;
  periodId: string;
  reason: string;
  requestedById: string;
  requestedAt: Date;
}

export interface ReviewPromotionExceptionData {
  status: PromotionExceptionStatus.APPROVED | PromotionExceptionStatus.REJECTED;
  reviewedById: string;
  reviewedAt: Date;
  reviewComment: string | null;
}

export interface PromotionExceptionFilter {
  iesId?: string;
  periodId?: string;
  beneficiaryId?: string;
  status?: PromotionExceptionStatus;
  search?: string;
}

/** Persistence contract for promotion exception requests, across IES schemas. */
export abstract class PromotionExceptionDao {
  abstract createExceptionInIes(
    iesId: string,
    data: CreatePromotionExceptionData,
    tx: Transaction,
  ): Promise<PromotionException>;

  abstract findExceptionById(
    id: string,
  ): Promise<PromotionExceptionItem | null>;

  abstract findExceptionForUpdate(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<PromotionException | null>;

  abstract findExceptionByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<PromotionException | null>;

  abstract reviewExceptionInIes(
    iesId: string,
    id: string,
    data: ReviewPromotionExceptionData,
    tx: Transaction,
  ): Promise<PromotionException>;

  abstract findExceptionsConsolidated(
    filter: PromotionExceptionFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<PromotionExceptionItem>>;
}
