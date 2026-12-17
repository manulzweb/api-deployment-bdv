import type { Page } from '../../../common/dto/page.js';
import type {
  SelfReportAvailabilityResponseDto,
  SelfReportDetailResponseDto,
  SelfReportPageResponseDto,
  SelfReportResponseDto,
} from '../dto/self-report-response.dto.js';
import type {
  OpenSelfReportWindow,
  SelfReport,
  SelfReportAnswer,
  SelfReportAvailability,
  SelfReportForm,
  SelfReportFormQuestion,
  SelfReportSummary,
  SelfReportView,
} from '../self-reports.types.js';

const toWindowResponse = (window: OpenSelfReportWindow) => ({
  periodId: window.periodId,
  windowName: window.windowName,
  startDate: window.startDate.toISOString(),
  endDate: window.endDate.toISOString(),
});

const toAnswers = (answers: SelfReportAnswer[]) =>
  answers.map(({ questionId, optionId, answerText }) => ({
    questionId,
    optionId,
    answerText,
  }));

const toQuestionFields = (question: SelfReportFormQuestion) => ({
  id: question.id,
  code: question.code,
  text: question.text,
  responseType: question.responseType,
  required: question.required,
  conditionOptionId: question.conditionOptionId,
});

/** The questions as the student sees them: options without scores. */
const toStudentForm = (form: SelfReportForm) => ({
  id: form.id,
  version: form.version,
  questions: form.questions.map((question) => ({
    ...toQuestionFields(question),
    options: question.options.map(({ id, label, value }) => ({
      id,
      label,
      value,
    })),
  })),
});

/** The version answered, as the administrator sees it (with scores). */
const toAnsweredForm = (form: SelfReportForm) => ({
  id: form.id,
  version: form.version,
  questions: form.questions.map((question) => ({
    ...toQuestionFields(question),
    scored: question.scored,
    options: question.options.map(({ id, label, value, score }) => ({
      id,
      label,
      value,
      score,
    })),
  })),
});

const toDetailForm = ({ form, showScores }: SelfReportView) => {
  if (!form) return null;
  return showScores ? toAnsweredForm(form) : toStudentForm(form);
};

const toSummaryResponse = (report: SelfReportSummary) => ({
  id: report.id,
  submittedAt: report.submittedAt.toISOString(),
  beneficiaryId: report.beneficiaryId,
  fullName: report.fullName,
  documentNumber: report.documentNumber,
  trend: report.trend,
  iesId: report.iesId,
  iesName: report.iesName,
  programId: report.programId,
  programName: report.programName,
  periodId: report.periodId,
  windowName: report.windowName,
  formId: report.formId,
});

/** Maps self-reports and the availability to response DTOs. */
export const SelfReportMapper = {
  /** The report just submitted, with the student's own answers. */
  toResponse(
    report: SelfReport & { answers: SelfReportAnswer[] },
  ): SelfReportResponseDto {
    return {
      id: report.id,
      iesId: report.iesId,
      beneficiaryId: report.beneficiaryId,
      periodId: report.periodId,
      windowName: report.windowName,
      formId: report.formId,
      trend: report.trend,
      submittedAt: report.submittedAt.toISOString(),
      answers: toAnswers(report.answers),
    };
  },

  /**
   * `form` and `answers` stay null when the service withheld them; the form
   * carries scores only when the service allowed them (`showScores`).
   */
  toDetailResponse(report: SelfReportView): SelfReportDetailResponseDto {
    return {
      ...toSummaryResponse(report),
      legacyAnswers: report.legacyAnswers,
      form: toDetailForm(report),
      answers: report.answers ? toAnswers(report.answers) : null,
    };
  },

  /** List rows carry no answers. */
  toPageResponse(page: Page<SelfReportSummary>): SelfReportPageResponseDto {
    return { data: page.data.map(toSummaryResponse), meta: { ...page.meta } };
  },

  /**
   * The form travels only when the student may answer it; a previous
   * submission shows only its result, as F8.2 asks.
   */
  toAvailabilityResponse(
    availability: SelfReportAvailability,
  ): SelfReportAvailabilityResponseDto {
    const { status, window, form, submission } = availability;
    return {
      status,
      window: window ? toWindowResponse(window) : null,
      form: form ? toStudentForm(form) : null,
      submission: submission
        ? {
            id: submission.id,
            trend: submission.trend,
            submittedAt: submission.submittedAt.toISOString(),
          }
        : null,
    };
  },
};
