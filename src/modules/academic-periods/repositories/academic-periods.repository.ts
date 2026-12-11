import type { StoredRecord } from '../../../common/persistence/in-memory-store.js';
import type { Transaction } from '../../../common/persistence/transaction-runner.js';
import type { AcademicPeriod } from '../academic-periods.types.js';
import type { PeriodQueryDto } from '../dto/period-query.dto.js';

export type NewPeriod = Omit<AcademicPeriod, keyof StoredRecord>;

export abstract class AcademicPeriodsRepository {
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
  /** Returns the matches, most recent first. */
  abstract findAll(query: PeriodQueryDto): Promise<AcademicPeriod[]>;
  abstract update(
    id: string,
    changes: Partial<NewPeriod>,
    tx?: Transaction,
  ): Promise<AcademicPeriod>;
}
