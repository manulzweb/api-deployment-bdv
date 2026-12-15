import type { SelfReportForm } from '../self-reports.types.js';

/**
 * Raised when a stored form version does not follow the questions format, so
 * no unknown question shape reaches a student. It carries only the form id:
 * the questions are not copied into logs.
 */
export class InvalidSelfReportFormError extends Error {
  constructor(readonly formId: string) {
    super(`Self-report form "${formId}" has invalid questions.`);
    this.name = InvalidSelfReportFormError.name;
  }
}

/** Versions of the questionnaire (`public.self_report_forms`). */
export abstract class SelfReportFormDao {
  /**
   * Active versions, lowest version first. Throws
   * {@link InvalidSelfReportFormError} when one of them is malformed.
   */
  abstract findActive(): Promise<SelfReportForm[]>;
}
