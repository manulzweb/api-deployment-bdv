import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { AcademicPeriod } from '../academic-periods.types.js';
import type { PeriodQueryDto } from '../dto/period-query.dto.js';

export type NewPeriod = Omit<AcademicPeriod, keyof BaseEntity>;

export type PeriodFilter = Omit<PeriodQueryDto, keyof PaginationQueryDto>;

export abstract class AcademicPeriodDao {
  abstract create(data: NewPeriod, tx?: Transaction): Promise<AcademicPeriod>;
  abstract findById(
    id: string,
    tx?: Transaction,
  ): Promise<AcademicPeriod | null>;
  /** Compares the code ignoring case. */
  abstract findByCode(
    code: string,
    tx?: Transaction,
  ): Promise<AcademicPeriod | null>;
  /** One page of matches, most recent first, then by id. */
  abstract findAll(
    filter: PeriodFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<AcademicPeriod>>;
  abstract update(
    id: string,
    changes: Partial<NewPeriod>,
    tx?: Transaction,
  ): Promise<AcademicPeriod>;
}
