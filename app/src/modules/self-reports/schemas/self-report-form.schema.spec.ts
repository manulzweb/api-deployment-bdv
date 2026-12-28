import { describe, expect, it } from 'vitest';
import {
  createSelfReportFormSchema,
  selfReportFormQuerySchema,
  storedFormQuestionsSchema,
  trendBandsSchema,
} from './self-report-form.schema.js';

const withScore = (...scores: number[]) => ({
  questionIds: ['srq-01'],
  scoring: {
    optionScores: scores.map((score) => ({ optionId: 'srq-01-yes', score })),
    trendBands: [{ trend: 'NEUTRAL', minimum: 0 }],
  },
});

describe('createSelfReportFormSchema', () => {
  it.each([0, 0.07, 3.35, 999.99])('takes a score of %d', (score) => {
    expect(createSelfReportFormSchema.safeParse(withScore(score)).success).toBe(
      true,
    );
  });

  it('takes any number of questions of the bank', () => {
    expect(
      createSelfReportFormSchema.parse({ questionIds: ['srq-01'] }),
    ).toEqual({
      questionIds: ['srq-01'],
    });
    const all = Array.from({ length: 26 }, (_, i) => `srq-${i + 1}`);
    expect(
      createSelfReportFormSchema.safeParse({ questionIds: all }).success,
    ).toBe(true);
  });

  it.each([
    ['no questions', { questionIds: [] }],
    ['a repeated question', { questionIds: ['srq-01', 'srq-01'] }],
    ['a required flag', { questionIds: ['srq-01'], required: ['srq-01'] }],
    ['bands out of the scoring', { questionIds: ['srq-01'], trendBands: [] }],
    ['a negative score', withScore(-1)],
    ['a score the column would round', withScore(1.005)],
    ['a score over the column', withScore(1000)],
    ['an option scored twice', withScore(1, 2)],
    [
      'a scoring without bands',
      {
        questionIds: ['srq-01'],
        scoring: { optionScores: [], trendBands: [] },
      },
    ],
    ['an empty id', { questionIds: [''] }],
  ])('rejects %s', (_case, body) => {
    expect(createSelfReportFormSchema.safeParse(body).success).toBe(false);
  });
});

describe('selfReportFormQuerySchema', () => {
  it('reads the active filter as a boolean', () => {
    expect(selfReportFormQuerySchema.parse({ active: 'true' })).toEqual({
      page: 1,
      limit: 20,
      active: true,
    });
    expect(selfReportFormQuerySchema.parse({}).active).toBeUndefined();
  });

  it('rejects other values', () => {
    expect(selfReportFormQuerySchema.safeParse({ active: 'yes' }).success).toBe(
      false,
    );
  });
});

describe('stored formats', () => {
  const storedQuestion = {
    questionId: 'srq-17',
    code: 'Q17',
    text: 'Synthetic question',
    responseType: 'BINARY',
    required: true,
    scored: true,
    displayOrder: 17,
    conditionOptionId: null,
    options: [
      {
        id: 'srq-17-yes',
        label: 'Sí',
        value: 'YES',
        score: 0,
        displayOrder: 1,
      },
      {
        id: 'srq-17-no',
        label: 'No',
        value: 'NO',
        score: null,
        displayOrder: 2,
      },
    ],
  };

  it('reads the copy of the questions a version keeps', () => {
    expect(storedFormQuestionsSchema.safeParse([storedQuestion]).success).toBe(
      true,
    );
  });

  it.each([
    ['the format of the old seeds', [{ id: 'mood', text: 'Q', type: 'text' }]],
    [
      'ids and required only, without the copy',
      [{ questionId: 'srq-01', required: true }],
    ],
    [
      'an unknown response type',
      [{ ...storedQuestion, responseType: 'SCALE' }],
    ],
    ['no questions', []],
  ])('does not read %s', (_case, questions) => {
    expect(storedFormQuestionsSchema.safeParse(questions).success).toBe(false);
  });

  it('reads trend bands with a known trend and a finite minimum', () => {
    expect(
      trendBandsSchema.safeParse([{ trend: 'ON_ALERT', minimum: 0 }]).success,
    ).toBe(true);
    expect(
      trendBandsSchema.safeParse([{ trend: 'GOOD', minimum: 0 }]).success,
    ).toBe(false);
  });
});
