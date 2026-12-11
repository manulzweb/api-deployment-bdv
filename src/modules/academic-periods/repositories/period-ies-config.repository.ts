import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { PeriodIesConfig } from '../academic-periods.types.js';

export type PeriodIesKey = Pick<PeriodIesConfig, 'periodId' | 'iesId'>;

export type PeriodIesChanges = Partial<
  Omit<PeriodIesConfig, keyof BaseEntity | keyof PeriodIesKey>
>;

export abstract class PeriodIesConfigRepository {
  abstract find(
    key: PeriodIesKey,
    tx?: Transaction,
  ): Promise<PeriodIesConfig | null>;
  /** Creates the configuration, or changes only the given fields. */
  abstract upsert(
    key: PeriodIesKey,
    changes: PeriodIesChanges,
    tx?: Transaction,
  ): Promise<PeriodIesConfig>;
}
