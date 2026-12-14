import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  NewSelfReport,
  SelfReport,
  SelfReportSummary,
} from '../self-reports.types.js';

/** The unique key of `self_reports`, in the schema of `iesId`. */
export interface SelfReportWindowKey {
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  windowName: string;
}

/** Filters already restricted to the user's scope by the service. */
export interface SelfReportFilters {
  iesId?: string;
  beneficiaryId?: string;
  documentNumber?: string;
  programId?: string;
  dateFrom?: Date;
  dateTo?: Date;
  page: number;
  limit: number;
}

/** Raised by `create` when the unique key (beneficiary, period, window) is taken. */
export class DuplicateSelfReportError extends Error {
  constructor() {
    super('The self-report of this window already exists.');
  }
}

/** Self-reports of every IES schema. */
export abstract class SelfReportDao {
  abstract findByWindow(
    key: SelfReportWindowKey,
    tx?: Transaction,
  ): Promise<SelfReport | null>;

  /**
   * Inserts the report in the schema of `data.iesId`. The unique index of
   * `self_reports` decides between concurrent submissions: the loser gets
   * {@link DuplicateSelfReportError}, and no other error is translated to it.
   */
  abstract create(data: NewSelfReport, tx?: Transaction): Promise<SelfReport>;

  /** Looks the id up across every IES. */
  abstract findById(id: string): Promise<SelfReport | null>;

  /**
   * One page of the matches of every IES together (not one page per IES),
   * newest submission first and then by id, so the order is stable.
   */
  abstract findAll(
    filters: SelfReportFilters,
  ): Promise<{ data: SelfReportSummary[]; total: number }>;
}
