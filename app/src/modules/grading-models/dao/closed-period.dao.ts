import type { Transaction } from '../../../common/ports/transaction-runner.js';

/** A period that no new grading model may cover. */
export interface ClosedPeriod {
  id: string;
  code: string;
}

/**
 * Reads the periods that are closed for an IES: closed for everyone
 * (`academic_periods.status`) or only for it (`period_ies_configs.closed`),
 * the same rule as `bdv_assert_period_not_closed` in the database.
 */
export abstract class ClosedPeriodDao {
  /** Closed periods that start on `from` or later, earliest first. */
  abstract findStartingFrom(
    query: { iesId: string; from: Date },
    tx?: Transaction,
  ): Promise<ClosedPeriod[]>;
}
