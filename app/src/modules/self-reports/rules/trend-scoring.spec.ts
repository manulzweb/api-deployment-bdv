import { describe, expect, it } from 'vitest';
import {
  optionId,
  syntheticBank,
  syntheticForm,
} from '../../../../test/fixtures/self-reports.js';
import type {
  SelfReportAnswer,
  SelfReportForm,
} from '../self-reports.types.js';
import {
  SelfReportScoringIncompleteError,
  calculateTrend,
  isScoringComplete,
  trendForAverage,
} from './trend-scoring.js';

/** Stored answers choosing these values, by question. */
const chose = (choices: Record<string, string>): SelfReportAnswer[] =>
  Object.entries(choices).map(([questionId, value]) => ({
    questionId,
    optionId: optionId(questionId, value),
    answerText: null,
  }));

const text = (questionId: string, answerText: string): SelfReportAnswer => ({
  questionId,
  optionId: null,
  answerText,
});

describe('calculateTrend (synthetic scoring, 0 to 4)', () => {
  const form = syntheticForm();

  it('averages the scores of the answers that count', () => {
    // 4 + 3 + 4 (NO, reversed) + 4 (NEVER, reversed) = 15 / 4 = 3.75
    const answers = chose({
      'sq-1': 'ALWAYS',
      'sq-2': 'QUITE_A_LOT',
      'sq-3': 'NO',
      'sq-5': 'NEVER',
    });

    expect(calculateTrend(form, answers)).toBe('VERY_POSITIVE');
  });

  it('divides by the answers that count, not by the questions of the form', () => {
    // Only two scored answers: (2 + 3) / 2 = 2.5, POSITIVE. Dividing by the
    // four scored questions would give 1.25, ON_ALERT.
    const answers = chose({ 'sq-1': 'SOMETIMES', 'sq-2': 'QUITE_A_LOT' });

    expect(calculateTrend(form, answers)).toBe('POSITIVE');
  });

  it('scores reversed questions in reverse', () => {
    // sq-5 is reversed: ALWAYS scores 0, NEVER scores 4.
    expect(calculateTrend(form, chose({ 'sq-5': 'ALWAYS' }))).toBe('ON_ALERT');
    expect(calculateTrend(form, chose({ 'sq-5': 'NEVER' }))).toBe(
      'VERY_POSITIVE',
    );
  });

  it('leaves open answers out of the average', () => {
    // sq-3 YES (reversed) scores 0; the text of sq-4 does not count.
    const answers = [
      ...chose({ 'sq-1': 'ALWAYS', 'sq-3': 'YES' }),
      text('sq-4', 'Tutoring'),
    ];

    // (4 + 0) / 2 = 2: NEUTRAL, not (4 + 0) / 3.
    expect(calculateTrend(form, answers)).toBe('NEUTRAL');
  });

  it('gives a band from its minimum, inclusive', () => {
    // (2 + 1) / 2 = 1.5, exactly the minimum of NEUTRAL.
    const answers = chose({ 'sq-1': 'SOMETIMES', 'sq-2': 'FAIR' });

    expect(calculateTrend(form, answers)).toBe('NEUTRAL');
  });

  it('gives null, not a default trend, when no answer counts', () => {
    expect(calculateTrend(form, [text('sq-4', 'Tutoring')])).toBeNull();
    expect(calculateTrend(form, [])).toBeNull();
  });

  it('ignores an option that is not in the form', () => {
    const answers = [
      ...chose({ 'sq-1': 'ALWAYS' }),
      { questionId: 'other', optionId: 'other-yes', answerText: null },
    ];

    expect(calculateTrend(form, answers)).toBe('VERY_POSITIVE');
  });
});

describe('incomplete scoring', () => {
  const incomplete = (form: SelfReportForm) => {
    expect(isScoringComplete(form)).toBe(false);
    expect(() => calculateTrend(form, chose({ 'sq-1': 'ALWAYS' }))).toThrow(
      SelfReportScoringIncompleteError,
    );
  };

  it('accepts the synthetic scoring', () => {
    expect(isScoringComplete(syntheticForm())).toBe(true);
  });

  it('rejects scored questions with options without a score', () => {
    incomplete(syntheticForm({ questions: syntheticBank({ scored: false }) }));
  });

  it('ignores the missing scores of questions that do not count', () => {
    const questions = syntheticBank().map((question) =>
      question.scored
        ? question
        : {
            ...question,
            options: question.options.map((o) => ({ ...o, score: null })),
          },
    );

    expect(isScoringComplete(syntheticForm({ questions }))).toBe(true);
  });

  it('rejects a version without bands', () => {
    incomplete(syntheticForm({ trendBands: null }));
    incomplete(syntheticForm({ trendBands: [] }));
  });

  it('rejects bands that are not ascending', () => {
    incomplete(
      syntheticForm({
        trendBands: [
          { trend: 'ON_ALERT', minimum: 0 },
          { trend: 'POSITIVE', minimum: 2 },
          { trend: 'NEUTRAL', minimum: 2 },
        ],
      }),
    );
  });

  it('rejects two bands for one trend', () => {
    incomplete(
      syntheticForm({
        trendBands: [
          { trend: 'ON_ALERT', minimum: 0 },
          { trend: 'ON_ALERT', minimum: 2 },
        ],
      }),
    );
  });

  it('rejects bands that leave the lowest scores without a trend', () => {
    incomplete(
      syntheticForm({ trendBands: [{ trend: 'POSITIVE', minimum: 1 }] }),
    );
  });

  it('names the form, never the answers', () => {
    const form = syntheticForm({ trendBands: null });

    expect(() => calculateTrend(form, [text('sq-4', 'private')])).toThrow(
      /form-v1/,
    );
    expect(() => calculateTrend(form, [text('sq-4', 'private')])).not.toThrow(
      /private/,
    );
  });
});

describe('trendForAverage', () => {
  const bands = syntheticForm().trendBands ?? [];

  it.each([
    [0, 'ON_ALERT'],
    [1.49, 'ON_ALERT'],
    [1.5, 'NEUTRAL'],
    [2.5, 'POSITIVE'],
    [3.49, 'POSITIVE'],
    [3.5, 'VERY_POSITIVE'],
    [4, 'VERY_POSITIVE'],
  ])('classifies %d as %s', (average, trend) => {
    expect(trendForAverage('form-v1', bands, average)).toBe(trend);
  });

  it('refuses an average below every band', () => {
    expect(() => trendForAverage('form-v1', bands, -1)).toThrow(
      SelfReportScoringIncompleteError,
    );
  });
});
