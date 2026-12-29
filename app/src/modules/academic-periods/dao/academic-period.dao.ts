import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { AcademicPeriod } from '../academic-periods.types.js';
import type { PeriodQueryDto } from '../dto/period-query.dto.js';

export type NewPeriod = Omit<AcademicPeriod, keyof BaseEntity>;

export type PeriodFilter = Omit<PeriodQueryDto, keyof PaginationQueryDto>;

export abstract class AcademicPeriodDao {
  /** Checks references stored in the JSON calendar before it is written. */
  abstract hasCalendarTargets(
    modelIds: string[],
    iesIds: string[],
    tx: Transaction,
  ): Promise<boolean>;

  /** Returns the versions in effect at the beginning of the semester. */
  abstract calendarModels(
    iesIds: string[],
    startDate: Date,
  ): Promise<Array<{ iesId: string; modelId: string; cutoffs: number }>>;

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
  /** Names of the self-report windows of a period that already have reports. */
  abstract answeredSelfReportWindows(
    periodId: string,
    tx: Transaction,
  ): Promise<string[]>;

  /**
   * Active students whose tracking record of the period is not CLOSED, in one
   * IES or in all those that have not closed the period on their own.
   */
  abstract countPendingTracking(
    target: { periodId: string; iesId?: string },
    tx: Transaction,
  ): Promise<number>;

  /**
   * Locks the period row (`FOR NO KEY UPDATE`) until `tx` ends. Every change
   * of the period or of its IES configurations calls it before reading them,
   * so two of them run one after the other. Writes that
   * hold the period with `FOR SHARE` finish first, and those that start later
   * wait and then see the closure. Foreign keys to the period still work.
   */
  abstract lockForChange(id: string, tx: Transaction): Promise<void>;
}
