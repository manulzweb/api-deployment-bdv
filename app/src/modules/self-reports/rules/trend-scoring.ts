import type {
  SelfReportAnswer,
  SelfReportForm,
  SelfReportTrend,
  TrendBand,
} from '../self-reports.types.js';

/**
 * Raised when a version cannot turn answers into a trend: it has no bands,
 * its bands are malformed, or a scored question has an option without a
 * score. It names the form only; answers never reach the message.
 */
export class SelfReportScoringIncompleteError extends Error {
  constructor(
    readonly formId: string,
    readonly reason: string,
  ) {
    super(`Self-report form "${formId}" has no complete scoring: ${reason}`);
    this.name = SelfReportScoringIncompleteError.name;
  }
}

/**
 * The trend of the answers, as the functional description defines it: the
 * average of the scores of the answers that count, classified by the bands of
 * the version. An answer counts when its question is `scored` and it chose an
 * option; open answers and unanswered optional questions do not. The average
 * is divided by the answers that count, never by a fixed number, and is not
 * rounded (no rounding rule is defined). Null when no answer counts.
 */
export function calculateTrend(
  form: SelfReportForm,
  answers: SelfReportAnswer[],
): SelfReportTrend | null {
  assertScoringComplete(form);
  const scores = scoresOf(form, answers);
  if (scores.length === 0) return null;
  const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  return trendForAverage(form.id, form.trendBands ?? [], average);
}

/**
 * Whether the version can calculate trends: valid bands, and a score on
 * every option of every scored question, so no answer is left without one.
 */
export function isScoringComplete(form: SelfReportForm): boolean {
  try {
    assertScoringComplete(form);
    return true;
  } catch (error) {
    if (error instanceof SelfReportScoringIncompleteError) return false;
    throw error;
  }
}

/** Throws {@link SelfReportScoringIncompleteError} when the version cannot score. */
export function assertScoringComplete(
  form: Pick<SelfReportForm, 'id' | 'questions' | 'trendBands'>,
): void {
  const incomplete = (reason: string) =>
    new SelfReportScoringIncompleteError(form.id, reason);

  const scored = form.questions.filter(({ scored }) => scored);
  const missingScore = scored.find(({ options }) =>
    options.some(({ score }) => score === null),
  );
  if (missingScore)
    throw incomplete(`"${missingScore.code}" has options without a score.`);

  const bands = form.trendBands;
  if (!bands || bands.length === 0) throw incomplete('it has no trend bands.');
  if (new Set(bands.map(({ trend }) => trend)).size !== bands.length) {
    throw incomplete('a trend has two bands.');
  }
  if (!areAscending(bands.map(({ minimum }) => minimum))) {
    throw incomplete('the band minimums are not finite and ascending.');
  }
  const lowest = lowestScore(scored.flatMap(({ options }) => options));
  if (lowest !== null && lowest < (bands[0]?.minimum ?? lowest)) {
    throw incomplete('some averages fall below the lowest band.');
  }
}

/**
 * The trend of the band with the greatest minimum that the average reaches.
 * Which trend sits on top is the scoring's choice: a high average is not
 * assumed to be positive.
 */
export function trendForAverage(
  formId: string,
  bands: TrendBand[],
  average: number,
): SelfReportTrend {
  const band = bands.findLast(({ minimum }) => minimum <= average);
  if (!band) {
    throw new SelfReportScoringIncompleteError(
      formId,
      'the average is below every band.',
    );
  }
  return band.trend;
}

/** Scores of the answers that count, read from the options of the version. */
function scoresOf(form: SelfReportForm, answers: SelfReportAnswer[]): number[] {
  const options = new Map(
    form.questions
      .filter(({ scored }) => scored)
      .flatMap(({ options: list }) =>
        list.map((option) => [option.id, option]),
      ),
  );
  return answers.flatMap(({ optionId }) => {
    const score = optionId ? options.get(optionId)?.score : undefined;
    return score === undefined || score === null ? [] : [score];
  });
}

function lowestScore(options: { score: number | null }[]): number | null {
  const scores = options.flatMap(({ score }) =>
    score === null ? [] : [score],
  );
  return scores.length === 0 ? null : Math.min(...scores);
}

/** Finite numbers, each greater than the one before. */
function areAscending(numbers: number[]): boolean {
  const last = numbers.reduce<number | null>(
    (previous, current) =>
      previous !== null && Number.isFinite(current) && current > previous
        ? current
        : null,
    Number.NEGATIVE_INFINITY,
  );
  return last !== null;
}
