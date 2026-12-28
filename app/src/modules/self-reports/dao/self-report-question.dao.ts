import type { PageRows } from '../../../common/dto/page.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { OptionScore, SelfReportQuestion } from '../self-reports.types.js';

/**
 * The bank of preset questions (`public.self_report_questions`). Only the
 * scores of its options change; the questions are read only.
 */
export abstract class SelfReportQuestionDao {
  /** One page of the bank, in display order, each with its options. */
  abstract findPage(page: {
    page: number;
    limit: number;
  }): Promise<PageRows<SelfReportQuestion>>;

  abstract findById(id: string): Promise<SelfReportQuestion | null>;

  /** The whole bank (26 questions), to resolve the questions of a version. */
  abstract findAll(): Promise<SelfReportQuestion[]>;

  /** Sets the points of those options; the versions published keep theirs. */
  abstract saveScores(scores: OptionScore[], tx: Transaction): Promise<void>;
}
