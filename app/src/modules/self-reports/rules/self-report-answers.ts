import { BadRequestException } from '@nestjs/common';
import type {
  SelfReportAnswer,
  SelfReportForm,
  SelfReportFormQuestion,
} from '../self-reports.types.js';

/** An answer as the student sends it: an option, or a text. */
export interface SubmittedAnswer {
  questionId: string;
  optionId?: string | undefined;
  text?: string | undefined;
}

/**
 * Checks the answers against the version answered and returns them as they
 * are stored. Answers 400 listing every problem: questions that are not in
 * the version or are answered twice, an option of another question, an
 * option for an open question or a text for a closed one, a conditional
 * question answered while its condition is not met, and a visible required
 * question left unanswered. Messages name ids and codes, never the text.
 */
export function assertValidAnswers(
  form: SelfReportForm,
  answers: SubmittedAnswer[],
): SelfReportAnswer[] {
  const byId = new Map(
    form.questions.map((question) => [question.id, question]),
  );
  const chosen = new Set(answers.flatMap(({ optionId }) => optionId ?? []));
  const errors = [
    ...findAnswerErrors(byId, answers, chosen),
    ...findUnanswered(form.questions, answers, chosen),
  ];
  if (errors.length > 0) throw new BadRequestException(errors);

  return answers.map(({ questionId, optionId, text }) => ({
    questionId,
    optionId: optionId ?? null,
    answerText: text ?? null,
  }));
}

/** A question is visible when it has no condition or its option was chosen. */
function isVisible(
  question: SelfReportFormQuestion,
  chosen: ReadonlySet<string>,
): boolean {
  return !question.conditionOptionId || chosen.has(question.conditionOptionId);
}

function findAnswerErrors(
  byId: ReadonlyMap<string, SelfReportFormQuestion>,
  answers: SubmittedAnswer[],
  chosen: ReadonlySet<string>,
): string[] {
  const seen = new Set<string>();
  return answers.flatMap((answer, index) => {
    const path = `answers.${index}`;
    const question = byId.get(answer.questionId);
    if (!question) {
      return [
        `${path}.questionId: "${answer.questionId}" is not in this form.`,
      ];
    }
    if (seen.has(question.id)) {
      return [`${path}.questionId: "${question.code}" is answered twice.`];
    }
    seen.add(question.id);
    if (!isVisible(question, chosen)) {
      return [
        `${path}: "${question.code}" applies only after its condition is met.`,
      ];
    }
    return shapeErrors(path, question, answer);
  });
}

/** An open question takes only a text; a closed one, only one of its options. */
function shapeErrors(
  path: string,
  question: SelfReportFormQuestion,
  { optionId, text }: SubmittedAnswer,
): string[] {
  if (question.responseType === 'OPEN_TEXT') {
    if (optionId !== undefined || text === undefined) {
      return [`${path}: "${question.code}" takes a text, not an option.`];
    }
    return [];
  }
  if (text !== undefined || optionId === undefined) {
    return [
      `${path}: "${question.code}" takes one of its options, not a text.`,
    ];
  }
  if (!question.options.some(({ id }) => id === optionId)) {
    return [
      `${path}.optionId: "${optionId}" is not an option of "${question.code}".`,
    ];
  }
  return [];
}

function findUnanswered(
  questions: SelfReportFormQuestion[],
  answers: SubmittedAnswer[],
  chosen: ReadonlySet<string>,
): string[] {
  const answered = new Set(answers.map(({ questionId }) => questionId));
  return questions
    .filter(
      (question) =>
        question.required &&
        isVisible(question, chosen) &&
        !answered.has(question.id),
    )
    .map((question) => `answers: "${question.code}" is required.`);
}
