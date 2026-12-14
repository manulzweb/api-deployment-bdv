import type { Page } from '../../../common/dto/page.js';
import type {
  SelfReportAvailabilityResponseDto,
  SelfReportFormResponseDto,
  SelfReportPageResponseDto,
  SelfReportResponseDto,
  SelfReportSummaryResponseDto,
} from '../dto/self-report-response.dto.js';
import { SCALE_OPTIONS } from '../schemas/self-report-form.schema.js';
import type {
  OpenSelfReportWindow,
  SelfReportAvailability,
  SelfReportForm,
  SelfReportSummary,
  SelfReportView,
} from '../self-reports.types.js';

const toWindowResponse = (window: OpenSelfReportWindow) => ({
  periodId: window.periodId,
  windowName: window.windowName,
  startDate: window.startDate.toISOString(),
  endDate: window.endDate.toISOString(),
});

const toSummaryResponse = (
  report: SelfReportSummary,
): SelfReportSummaryResponseDto => ({
  id: report.id,
  iesId: report.iesId,
  beneficiaryId: report.beneficiaryId,
  documentNumber: report.documentNumber,
  fullName: report.fullName,
  programId: report.programId,
  periodId: report.periodId,
  windowName: report.windowName,
  formId: report.formId,
  trend: report.trend,
  submittedAt: report.submittedAt.toISOString(),
});

/** Maps self-reports, their forms and the availability to response DTOs. */
export const SelfReportMapper = {
  /** `answers` stays null when the service withheld them. */
  toResponse(report: SelfReportView): SelfReportResponseDto {
    return {
      id: report.id,
      iesId: report.iesId,
      beneficiaryId: report.beneficiaryId,
      periodId: report.periodId,
      windowName: report.windowName,
      formId: report.formId,
      answers:
        report.answers?.map(({ questionId, value }) => ({
          questionId,
          value,
        })) ?? null,
      trend: report.trend,
      submittedAt: report.submittedAt.toISOString(),
    };
  },

  /** List rows carry no answers. */
  toPageResponse(page: Page<SelfReportSummary>): SelfReportPageResponseDto {
    return { data: page.data.map(toSummaryResponse), meta: { ...page.meta } };
  },

  /** The previous submission shows only its result, as F8.2 asks. */
  toAvailabilityResponse(
    availability: SelfReportAvailability,
  ): SelfReportAvailabilityResponseDto {
    const { status, window, submission } = availability;
    return {
      status,
      window: window ? toWindowResponse(window) : null,
      submission: submission
        ? {
            id: submission.id,
            trend: submission.trend,
            submittedAt: submission.submittedAt.toISOString(),
          }
        : null,
    };
  },

  toFormResponse(
    form: SelfReportForm,
    window: OpenSelfReportWindow,
  ): SelfReportFormResponseDto {
    return {
      id: form.id,
      version: form.version,
      window: toWindowResponse(window),
      questions: form.questions.map((question) => ({
        id: question.id,
        text: question.text,
        scale: question.scale,
        required: question.required,
        options: [...SCALE_OPTIONS[question.scale]],
      })),
    };
  },
};
