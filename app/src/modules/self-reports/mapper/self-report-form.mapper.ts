import type { Page } from '../../../common/dto/page.js';
import type {
  SelfReportFormPageResponseDto,
  SelfReportFormResponseDto,
  SelfReportQuestionPageResponseDto,
  SelfReportQuestionResponseDto,
} from '../dto/self-report-response.dto.js';
import { isScoringComplete } from '../rules/trend-scoring.js';
import type {
  SelfReportForm,
  SelfReportFormQuestion,
  SelfReportOption,
  SelfReportQuestion,
} from '../self-reports.types.js';

/** An option with its score: only the administrator's routes use it. */
const toScoredOption = ({ id, label, value, score }: SelfReportOption) => ({
  id,
  label,
  value,
  score,
});

const toQuestionFields = (question: SelfReportFormQuestion) => ({
  id: question.id,
  code: question.code,
  text: question.text,
  responseType: question.responseType,
  required: question.required,
  conditionOptionId: question.conditionOptionId,
});

/** Answerable versions only; a legacy one has no bank questions. */
const answerable = (form: SelfReportForm) => !form.legacy;

/** Maps the question bank and the form versions to the administrator's DTOs. */
export const SelfReportFormMapper = {
  toQuestionResponse(
    question: SelfReportQuestion,
  ): SelfReportQuestionResponseDto {
    return {
      ...toQuestionFields(question),
      scored: question.scored,
      displayOrder: question.displayOrder,
      options: question.options.map(toScoredOption),
    };
  },

  toQuestionPageResponse(
    page: Page<SelfReportQuestion>,
  ): SelfReportQuestionPageResponseDto {
    return {
      data: page.data.map((question) =>
        SelfReportFormMapper.toQuestionResponse(question),
      ),
      meta: { ...page.meta },
    };
  },

  toFormResponse(form: SelfReportForm): SelfReportFormResponseDto {
    return {
      id: form.id,
      version: form.version,
      active: form.active,
      createdAt: form.createdAt.toISOString(),
      answerable: answerable(form),
      scoringComplete: answerable(form) && isScoringComplete(form),
      trendBands: form.trendBands
        ? form.trendBands.map(({ trend, minimum }) => ({ trend, minimum }))
        : null,
      questions: form.questions.map((question) => ({
        ...toQuestionFields(question),
        scored: question.scored,
        options: question.options.map(toScoredOption),
      })),
    };
  },

  toFormPageResponse(
    page: Page<SelfReportForm>,
  ): SelfReportFormPageResponseDto {
    return {
      data: page.data.map((form) => ({
        id: form.id,
        version: form.version,
        active: form.active,
        createdAt: form.createdAt.toISOString(),
        questionCount: form.questions.length,
        answerable: answerable(form),
        scoringComplete: answerable(form) && isScoringComplete(form),
      })),
      meta: { ...page.meta },
    };
  },
};
