import { BadRequestException } from '@nestjs/common';
import { SCALE_OPTIONS } from '../schemas/self-report-form.schema.js';
import type {
  AnswerValue,
  SelfReportAnswer,
  SelfReportQuestion,
} from '../self-reports.types.js';

/**
 * Throws 400 listing every problem of the answers against the questions of
 * the form: unknown or repeated questions, values outside the question's
 * scale and required questions left unanswered. The messages name questions
 * and options, never free text.
 */
export function assertValidAnswers(
  questions: SelfReportQuestion[],
  answers: SelfReportAnswer[],
): void {
  const errors = [
    ...findAnswerErrors(questions, answers),
    ...findMissingRequired(questions, answers),
  ];
  if (errors.length > 0) {
    throw new BadRequestException(errors);
  }
}

function findAnswerErrors(
  questions: SelfReportQuestion[],
  answers: SelfReportAnswer[],
): string[] {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const seen = new Set<string>();

  return answers.flatMap(({ questionId, value }, index) => {
    const path = `answers.${index}`;
    const question = byId.get(questionId);
    if (!question) {
      return [`${path}.questionId: "${questionId}" is not in this form.`];
    }
    if (seen.has(questionId)) {
      return [`${path}.questionId: "${questionId}" is answered twice.`];
    }
    seen.add(questionId);
    if (!acceptsValue(question, value)) {
      return [`${path}.value: "${value}" is not an option of "${questionId}".`];
    }
    return [];
  });
}

function findMissingRequired(
  questions: SelfReportQuestion[],
  answers: SelfReportAnswer[],
): string[] {
  const answered = new Set(answers.map(({ questionId }) => questionId));
  return questions
    .filter((question) => question.required && !answered.has(question.id))
    .map((question) => `answers: "${question.id}" is required.`);
}

function acceptsValue(
  question: SelfReportQuestion,
  value: AnswerValue,
): boolean {
  const options: readonly AnswerValue[] = SCALE_OPTIONS[question.scale];
  return options.includes(value);
}
