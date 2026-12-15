import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { PeriodIesConfig } from '../academic-periods.types.js';

export type PeriodIesKey = Pick<PeriodIesConfig, 'periodId' | 'iesId'>;

export type PeriodIesChanges = Partial<
  Omit<PeriodIesConfig, keyof BaseEntity | keyof PeriodIesKey>
>;

/** Which settings of a period to list. */
export interface PeriodIesFilter {
  periodId: string;
  iesId?: string;
  /** Only a pending closure request (requested and not yet closed). */
  pendingClosure?: boolean;
}

export abstract class PeriodIesConfigDao {
  abstract find(
    key: PeriodIesKey,
    tx?: Transaction,
  ): Promise<PeriodIesConfig | null>;
  /** One page of the settings of a period, oldest first, then by id. */
  abstract findByPeriod(
    filter: PeriodIesFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<PeriodIesConfig>>;
  /** Creates the configuration, or changes only the given fields. */
  abstract upsert(
    key: PeriodIesKey,
    changes: PeriodIesChanges,
    tx?: Transaction,
  ): Promise<PeriodIesConfig>;
}
