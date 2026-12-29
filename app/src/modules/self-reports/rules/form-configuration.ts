import { BadRequestException } from '@nestjs/common';
import type {
  OptionScore,
  SelfReportFormQuestion,
  SelfReportQuestion,
} from '../self-reports.types.js';

/**
 * The questions the administrator enabled, as a new version copies them:
 * the bank questions as they are now (text, options, scores, `required`,
 * condition), in the order of the bank. Answers 400 for questions that are
 * not in the bank, and for a conditional question (Q18) enabled without the
 * question its condition depends on (Q17).
 */
export function selectFormQuestions(
  questionIds: string[],
  bank: SelfReportQuestion[],
): SelfReportFormQuestion[] {
  const byId = new Map(bank.map((question) => [question.id, question]));
  const unknown = questionIds.filter((id) => !byId.has(id));
  if (unknown.length > 0) {
    throw new BadRequestException(
      unknown.map((id) => `questionIds: "${id}" is not in the question bank.`),
    );
  }

  const selected = bank.filter(({ id }) => questionIds.includes(id));
  assertConditionsSelected(selected, bank);
  return selected.sort((a, b) => a.displayOrder - b.displayOrder);
}

function assertConditionsSelected(
  selected: SelfReportQuestion[],
  bank: SelfReportQuestion[],
): void {
  const selectedIds = new Set(selected.map(({ id }) => id));
  const missing = selected.flatMap((question) => {
    if (!question.conditionOptionId) return [];
    const parent = questionOfOption(bank, question.conditionOptionId);
    if (parent && selectedIds.has(parent.id)) return [];
    return [
      `questionIds: "${question.code}" depends on "${parent?.code ?? 'another question'}", which is not enabled.`,
    ];
  });
  if (missing.length > 0) throw new BadRequestException(missing);
}

/**
 * The bank with those points in its options. Answers 400 for an option that is
 * not in the bank or belongs to a question that does not score.
 */
export function applyOptionScores(
  bank: SelfReportQuestion[],
  scores: OptionScore[],
): SelfReportQuestion[] {
  const invalid = scores.filter(
    ({ optionId }) => !questionOfOption(bank, optionId)?.scored,
  );
  if (invalid.length > 0) {
    throw new BadRequestException(
      invalid.map(
        ({ optionId }) =>
          `scoring.optionScores: "${optionId}" is not an option of a scored question.`,
      ),
    );
  }

  const byOption = new Map(
    scores.map(({ optionId, score }) => [optionId, score]),
  );
  return bank.map((question) => ({
    ...question,
    options: question.options.map((option) => ({
      ...option,
      score: byOption.get(option.id) ?? option.score,
    })),
  }));
}

/** The question an option belongs to. */
export function questionOfOption(
  questions: SelfReportQuestion[],
  optionId: string,
): SelfReportQuestion | undefined {
  return questions.find(({ options }) =>
    options.some(({ id }) => id === optionId),
  );
}
