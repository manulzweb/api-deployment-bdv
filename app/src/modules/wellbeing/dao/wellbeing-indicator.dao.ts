import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type {
  WellbeingDimension,
  WellbeingScale,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { WellbeingIndicator } from '../wellbeing.types.js';

export interface NewWellbeingIndicator {
  cycle: number;
  trackingRecordId: string;
  dimension: WellbeingDimension;
  indicator: string;
  scale: WellbeingScale;
  value: string;
  notes: string | null;
  userId: string;
}

export interface WellbeingIndicatorChanges {
  scale: WellbeingScale;
  value: string;
  notes: string | null;
  userId: string;
}

/** Closure state of a period, read while holding its rows with FOR SHARE. */
export interface PeriodWriteState {
  globallyClosed: boolean;
  closedForIes: boolean;
}

export interface WellbeingHistoryFilter {
  beneficiaryId: string;
  periodId?: string;
  dimension?: WellbeingDimension;
  indicator?: string;
  from?: Date;
  to?: Date;
}

/** Wellbeing indicators of the tracking records, in the schema of one IES. */
export abstract class WellbeingIndicatorDao {
  abstract frequency(
    iesId: string,
    id: string,
    tx?: Transaction,
  ): Promise<{ months: number | null; startDate: Date; endDate: Date }>;
  abstract setFrequency(
    iesId: string,
    id: string,
    months: number,
    tx: Transaction,
  ): Promise<boolean>;

  /**
   * Locks the period and its configuration for the IES with FOR SHARE until
   * the transaction ends and returns whether either is closed. Closing the
   * period updates one of those rows, so it waits for this transaction, and
   * this transaction waits for a closure already in progress.
   */
  abstract lockPeriodForWrite(
    iesId: string,
    periodId: string,
    tx: Transaction,
  ): Promise<PeriodWriteState>;

  abstract findInRecord(
    iesId: string,
    trackingRecordId: string,
    id: string,
    tx?: Transaction,
  ): Promise<WellbeingIndicator | null>;

  abstract findByIndicator(
    iesId: string,
    trackingRecordId: string,
    indicator: string,
    tx: Transaction,
    cycle: number,
  ): Promise<WellbeingIndicator | null>;

  /** Throws a 409 when the record already has that indicator. */
  abstract create(
    iesId: string,
    input: NewWellbeingIndicator,
    tx: Transaction,
  ): Promise<WellbeingIndicator>;

  abstract update(
    iesId: string,
    id: string,
    changes: WellbeingIndicatorChanges,
    tx: Transaction,
  ): Promise<WellbeingIndicator>;

  /** Indicators of one record, by dimension and indicator. */
  abstract listByRecord(
    iesId: string,
    trackingRecordId: string,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<WellbeingIndicator>>;

  /** Indicators of one beneficiary across periods, newest first. */
  abstract listHistory(
    iesId: string,
    filter: WellbeingHistoryFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<WellbeingIndicator>>;
}
