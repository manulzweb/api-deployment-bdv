import type { BeneficiaryStatus } from '../../common/enums/index.js';

/** General trends of section F8.3, as the tenant enum `SelfReportTrend` stores them. */
export const SELF_REPORT_TRENDS = [
  'VERY_POSITIVE',
  'POSITIVE',
  'NEUTRAL',
  'ON_ALERT',
] as const;

export type SelfReportTrend = (typeof SELF_REPORT_TRENDS)[number];

/** Frequency scale of section F8.2 (Always, Frequently, Sometimes, Never). */
export const FREQUENCY_OPTIONS = [
  'ALWAYS',
  'FREQUENTLY',
  'SOMETIMES',
  'NEVER',
] as const;

/**
 * Five emoji levels of section F8.2. They are labels, not scores: their order
 * and their weight in the trend are pending a functional decision.
 */
export const EMOJI_LEVELS = [
  'LEVEL_1',
  'LEVEL_2',
  'LEVEL_3',
  'LEVEL_4',
  'LEVEL_5',
] as const;

/** Answer scale of a question (proposed format, pending approval). */
type QuestionScale = 'FREQUENCY' | 'EMOJI';

export type AnswerValue =
  (typeof FREQUENCY_OPTIONS)[number] | (typeof EMOJI_LEVELS)[number];

/** One question of a form version (proposed format of `self_report_forms.questions`). */
export interface SelfReportQuestion {
  id: string;
  text: string;
  scale: QuestionScale;
  required: boolean;
}

/** A version of the questionnaire (`public.self_report_forms`). */
export interface SelfReportForm {
  id: string;
  version: number;
  questions: SelfReportQuestion[];
  active: boolean;
  createdAt: Date;
}

export interface SelfReportAnswer {
  questionId: string;
  value: AnswerValue;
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
  answers: SelfReportAnswer[];
  /** Nullable in the database; every report submitted through the API has one. */
  trend: SelfReportTrend | null;
  submittedAt: Date;
}

/**
 * A report as one user may see it. `answers` is null when they are withheld
 * (provisional privacy policy: only the student who answered sees them).
 */
export interface SelfReportView extends Omit<SelfReport, 'answers'> {
  answers: SelfReportAnswer[] | null;
}

export type NewSelfReport = Omit<SelfReport, 'id' | 'submittedAt'> & {
  trend: SelfReportTrend;
  submittedAt: Date;
};

/** Row of the administrative list: no answers, plus the beneficiary data to filter on. */
export interface SelfReportSummary extends Omit<SelfReport, 'answers'> {
  documentNumber: string;
  fullName: string;
  programId: string;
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
  'AVAILABLE' | 'NO_OPEN_WINDOW' | 'ALREADY_SUBMITTED' | 'NOT_ELIGIBLE';

export interface SelfReportAvailability {
  status: SelfReportAvailabilityStatus;
  window: OpenSelfReportWindow | null;
  submission: SelfReport | null;
}

export const SELF_REPORT_AUDIT_ENTITY = 'self_reports';

/** Published after a self-report is stored, for the risk and alert modules (F8.4, F11.1). */
export const SELF_REPORT_SUBMITTED_EVENT = 'self-report.submitted';

export interface SelfReportSubmittedEvent {
  selfReportId: string;
  beneficiaryId: string;
  iesId: string;
  periodId: string;
  windowName: string;
  trend: SelfReportTrend;
  submittedAt: Date;
}
