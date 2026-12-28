import type { BeneficiaryStatus } from '../../common/enums/index.js';

/** General trends of section F8.3, as the tenant enum `SelfReportTrend` stores them. */
export const SELF_REPORT_TRENDS = [
  'VERY_POSITIVE',
  'POSITIVE',
  'NEUTRAL',
  'ON_ALERT',
] as const;

export type SelfReportTrend = (typeof SELF_REPORT_TRENDS)[number];

/** How a question of the bank is answered (enum `SelfReportResponseType`). */
export const SELF_REPORT_RESPONSE_TYPES = [
  'FREQUENCY',
  'INTENSITY',
  'BINARY',
  'OPEN_TEXT',
] as const;

export type SelfReportResponseType =
  (typeof SELF_REPORT_RESPONSE_TYPES)[number];

/** Length of `self_report_answers.answer_text`. */
export const MAX_OPEN_ANSWER_LENGTH = 1000;

/** One option of a closed question. `score` is null until a scoring is approved. */
export interface SelfReportOption {
  id: string;
  questionId: string;
  label: string;
  value: string;
  score: number | null;
  displayOrder: number;
}

/** A preset question of the bank (`public.self_report_questions`). */
export interface SelfReportQuestion {
  id: string;
  code: string;
  text: string;
  responseType: SelfReportResponseType;
  /** Default for the versions that include it. */
  required: boolean;
  /** Whether its answer counts in the average. */
  scored: boolean;
  displayOrder: number;
  /** The question is shown only when this option (of another question) is chosen. */
  conditionOptionId: string | null;
  options: SelfReportOption[];
}

/** The points of one option. */
export interface OptionScore {
  optionId: string;
  score: number;
}

/** A trend and the lowest average that gets it. */
export interface TrendBand {
  trend: SelfReportTrend;
  minimum: number;
}

/**
 * A question as a version keeps it: the copy of the bank question taken when
 * the version was published (text, options, scores, order, `required`,
 * `scored` and condition). Later changes to the bank never reach it.
 */
export type SelfReportFormQuestion = SelfReportQuestion;

/**
 * A stored version of the questionnaire (`public.self_report_forms`), with
 * the questions it was published with. `legacy` marks a version of the old
 * JSON format: it can be read but not answered, and has no questions.
 */
export interface SelfReportForm {
  id: string;
  version: number;
  active: boolean;
  createdAt: Date;
  trendBands: TrendBand[] | null;
  legacy: boolean;
  questions: SelfReportFormQuestion[];
}

/** One answer as stored: the option chosen, or the text written. */
export interface SelfReportAnswer {
  questionId: string;
  optionId: string | null;
  answerText: string | null;
}

/**
 * Self-report of a beneficiary in one window of a period (`self_reports` of
 * the IES schema). `iesId` says which IES schema holds the row.
 */
export interface SelfReport {
  id: string;
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  windowName: string;
  formId: string;
  /** Null when no answer counts in the average (or in rows of old seeds). */
  trend: SelfReportTrend | null;
  submittedAt: Date;
}

export type NewSelfReport = Omit<SelfReport, 'id'> & {
  answers: SelfReportAnswer[];
};

/** Data of the beneficiary and its IES that the list, detail and export show. */
export interface SelfReportStudentProfile {
  documentNumber: string;
  fullName: string;
  programId: string;
  /** Null only if the IES or the program row no longer exists. */
  iesName: string | null;
  programName: string | null;
}

/**
 * Row of the list and the export. The program and IES are the CURRENT ones
 * of the beneficiary: the ones at the time of the submission are not stored.
 */
export type SelfReportSummary = SelfReport & SelfReportStudentProfile;

/**
 * A stored report with its answers. `legacyAnswers` marks a row of the old
 * JSON format: its answers are kept in that column and are not itemized.
 */
export interface SelfReportDetail extends SelfReportSummary {
  answers: SelfReportAnswer[];
  legacyAnswers: boolean;
}

/**
 * A report as one user may see it. `form` and `answers` are null when the
 * answers are withheld from that user (see `canSeeAnswers`); `showScores`
 * says whether the form travels with its scores (see `canSeeScores`).
 */
export interface SelfReportView extends SelfReportSummary {
  legacyAnswers: boolean;
  form: SelfReportForm | null;
  answers: SelfReportAnswer[] | null;
  showScores: boolean;
}

/** The window of a period that is open now. */
export interface OpenSelfReportWindow {
  periodId: string;
  windowName: string;
  startDate: Date;
  endDate: Date;
}

/** The beneficiary behind a STUDENT account, as the self-reports need it. */
export interface SelfReportBeneficiary {
  id: string;
  iesId: string;
  status: BeneficiaryStatus;
}

/** Why a student can or cannot submit now. */
type SelfReportAvailabilityStatus =
  | 'AVAILABLE'
  | 'NO_OPEN_WINDOW'
  | 'ALREADY_SUBMITTED'
  | 'NOT_ELIGIBLE'
  | 'FORM_NOT_READY';

export interface SelfReportAvailability {
  status: SelfReportAvailabilityStatus;
  window: OpenSelfReportWindow | null;
  /** The form to answer, only when AVAILABLE. */
  form: SelfReportForm | null;
  submission: SelfReport | null;
}

export const SELF_REPORT_AUDIT_ENTITY = 'self_reports';
export const SELF_REPORT_FORM_AUDIT_ENTITY = 'self_report_forms';

/** Published after a self-report is stored, for the risk and alert modules (F8.4, F11.1). */
export const SELF_REPORT_SUBMITTED_EVENT = 'self-report.submitted';

export interface SelfReportSubmittedEvent {
  selfReportId: string;
  beneficiaryId: string;
  iesId: string;
  periodId: string;
  windowName: string;
  trend: SelfReportTrend | null;
  submittedAt: Date;
}
