import type { PageRows } from '../../../common/dto/page.js';
import type { SelfReportQuestion } from '../self-reports.types.js';

/** The bank of preset questions (`public.self_report_questions`), read only. */
export abstract class SelfReportQuestionDao {
  /** One page of the bank, in display order, each with its options. */
  abstract findPage(page: {
    page: number;
    limit: number;
  }): Promise<PageRows<SelfReportQuestion>>;

  abstract findById(id: string): Promise<SelfReportQuestion | null>;

  /** The whole bank (26 questions), to resolve the questions of a version. */
  abstract findAll(): Promise<SelfReportQuestion[]>;
}
