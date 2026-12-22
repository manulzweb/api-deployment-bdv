import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { IesQueryDto } from '../dto/ies-query.dto.js';
import type { Ies } from '../ies.types.js';

export type NewIes = Omit<Ies, keyof BaseEntity>;

export interface IesFilter extends Omit<IesQueryDto, keyof PaginationQueryDto> {
  id?: string;
}

export abstract class IesDao {
  abstract create(data: NewIes, tx?: Transaction): Promise<Ies>;
  abstract findById(id: string, tx?: Transaction): Promise<Ies | null>;
  /** Compares the NIT ignoring case. */
  abstract findByNit(taxId: string, tx?: Transaction): Promise<Ies | null>;
  /** One page of matches sorted by name, then id. */
  abstract findAll(
    filter: IesFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<Ies>>;
  abstract update(
    id: string,
    changes: Partial<NewIes>,
    tx?: Transaction,
  ): Promise<Ies>;
}
