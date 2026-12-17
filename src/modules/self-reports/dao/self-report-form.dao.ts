import type { PageRows } from '../../../common/dto/page.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  SelfReportForm,
  SelfReportFormQuestion,
  TrendBand,
} from '../self-reports.types.js';

/**
 * Raised when a stored version has trend bands that do not follow their
 * format. It carries only the form id: configuration is not copied to logs.
 */
export class InvalidSelfReportFormError extends Error {
  constructor(readonly formId: string) {
    super(`Self-report form "${formId}" has invalid trend bands.`);
    this.name = InvalidSelfReportFormError.name;
  }
}

/** Raised when two versions are saved at once and take the same number. */
export class ConcurrentSelfReportFormError extends Error {
  constructor() {
    super('Another self-report form version was saved at the same time.');
    this.name = ConcurrentSelfReportFormError.name;
  }
}

/** A version to publish: the copy of its questions and its bands. */
export interface NewSelfReportFormVersion {
  questions: SelfReportFormQuestion[];
  trendBands: TrendBand[] | null;
}

/** Versions of the questionnaire (`public.self_report_forms`). */
export abstract class SelfReportFormDao {
  /** The active version with the highest number, the one students answer. */
  abstract findCurrent(tx?: Transaction): Promise<SelfReportForm | null>;

  /** One version, active or not: a report shows the version it answered. */
  abstract findById(id: string): Promise<SelfReportForm | null>;

  /** Versions, newest first. */
  abstract findPage(query: {
    page: number;
    limit: number;
    active?: boolean | undefined;
  }): Promise<PageRows<SelfReportForm>>;

  /**
   * Saves the next version as the only active one. The unique version
   * number decides between two concurrent saves: the loser gets
   * {@link ConcurrentSelfReportFormError}.
   */
  abstract create(
    data: NewSelfReportFormVersion,
    tx: Transaction,
  ): Promise<SelfReportForm>;
}
