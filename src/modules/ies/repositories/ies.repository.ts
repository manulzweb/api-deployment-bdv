import type { StoredRecord } from '../../../common/persistence/in-memory-store.js';
import type { Transaction } from '../../../common/persistence/transaction-runner.js';
import type { IesQueryDto } from '../dto/ies-query.dto.js';
import type { Ies } from '../ies.types.js';

export type NewIes = Omit<Ies, keyof StoredRecord>;

export interface IesFilter extends IesQueryDto {
  id?: string;
}

export abstract class IesRepository {
  abstract create(data: NewIes, tx?: Transaction): Promise<Ies>;
  abstract findById(id: string, tx?: Transaction): Promise<Ies | null>;
  /** Compares the NIT ignoring case. */
  abstract findByNit(taxId: string, tx?: Transaction): Promise<Ies | null>;
  /** Returns the matches sorted by name. */
  abstract findAll(filter: IesFilter): Promise<Ies[]>;
  abstract update(
    id: string,
    changes: Partial<NewIes>,
    tx?: Transaction,
  ): Promise<Ies>;
}
