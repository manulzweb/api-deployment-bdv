import type { SelfReportForm } from '../self-reports.types.js';

/** Versions of the questionnaire (`public.self_report_forms`). */
export abstract class SelfReportFormDao {
  /** Active versions, lowest version first. */
  abstract findActive(): Promise<SelfReportForm[]>;
}
