import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { ReportFilterNames, ReportFilters } from '../reports.types.js';

/** Reads the data of the reports from the consolidated views (public.v_*). */
export abstract class ReportDataDao {
  /** Whether every period, IES, program and student in the filters exists. */
  abstract referencesExist(filters: ReportFilters): Promise<boolean>;

  /**
   * Runs the work in one long read transaction, so every batch of a report
   * sees the same data.
   */
  abstract runInSnapshot<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;

  /** Names of what the filters point to, and of the IES the views leave out. */
  abstract filterNames(
    filters: ReportFilters,
    tx: Transaction,
  ): Promise<ReportFilterNames>;

  /** Reads the rows of the report in batches, in column order. */
  abstract readRows(
    filters: ReportFilters,
    tx: Transaction,
    onBatch: (rows: unknown[][]) => void,
  ): Promise<void>;
}
