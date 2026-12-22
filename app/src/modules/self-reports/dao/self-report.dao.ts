import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  NewSelfReport,
  SelfReport,
  SelfReportAnswer,
  SelfReportDetail,
  SelfReportSummary,
} from '../self-reports.types.js';

/** The unique key of `self_reports`, in the schema of `iesId`. */
export interface SelfReportWindowKey {
  interval?: { gte: Date; lte: Date };
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  windowName: string;
}

/** Filters already restricted to the user's scope by the service. */
export interface SelfReportFilters {
  iesId?: string | undefined;
  beneficiaryId?: string | undefined;
  documentNumber?: string | undefined;
  programId?: string | undefined;
  dateFrom?: Date | undefined;
  dateTo?: Date | undefined;
  page: number;
  limit: number;
}

/** Raised by `create` when the unique key (beneficiary, period, window) is taken. */
export class DuplicateSelfReportError extends Error {
  constructor() {
    super('The self-report of this window already exists.');
    this.name = DuplicateSelfReportError.name;
  }
}

/** Self-reports and their answers, in every IES schema. */
export abstract class SelfReportDao {
  abstract findByWindow(
    key: SelfReportWindowKey,
    tx?: Transaction,
  ): Promise<SelfReport | null>;

  /**
   * Inserts the report and one row per answer in the schema of
   * `data.iesId`, together. The unique index of `self_reports` decides
   * between concurrent submissions: the loser gets
   * {@link DuplicateSelfReportError}, and no other error is translated to it.
   */
  abstract create(data: NewSelfReport, tx?: Transaction): Promise<SelfReport>;

  /** Looks the id up across every IES, with the profile and the answers. */
  abstract findById(id: string): Promise<SelfReportDetail | null>;

  /**
   * One page of the matches of every IES together (not one page per IES),
   * newest submission first and then by id, so the order is stable.
   */
  abstract findAll(
    filters: SelfReportFilters,
  ): Promise<{ data: SelfReportSummary[]; total: number }>;

  /** The answers of these reports, with one query per IES, not per report. */
  abstract findAnswers(
    reports: Pick<SelfReport, 'id' | 'iesId'>[],
  ): Promise<Map<string, SelfReportAnswer[]>>;

  /** Beneficiary ids in `iesId` with at least one self-report in `periodId`. */
  abstract findSubmittedBeneficiaryIdsForPeriod(
    iesId: string,
    periodId: string,
  ): Promise<Set<string>>;
}
