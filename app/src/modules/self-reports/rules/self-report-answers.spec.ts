import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  optionId,
  syntheticAnswers,
  syntheticForm,
} from '../../../../test/fixtures/self-reports.js';
import {
  assertValidAnswers,
  type SubmittedAnswer,
} from './self-report-answers.js';

const form = syntheticForm();

/** The messages of the 400, or [] when the answers are valid. */
function errorsOf(answers: SubmittedAnswer[]): string[] {
  try {
    assertValidAnswers(form, answers);
    return [];
  } catch (error) {
    if (!(error instanceof BadRequestException)) throw error;
    const body = error.getResponse();
    return typeof body === 'object' && 'message' in body
      ? (body.message as string[])
      : [];
  }
}

const withYes = (extra: SubmittedAnswer[] = []): SubmittedAnswer[] => [
  ...syntheticAnswers().filter(({ questionId }) => questionId !== 'sq-3'),
  { questionId: 'sq-3', optionId: optionId('sq-3', 'YES') },
  ...extra,
];

describe('assertValidAnswers', () => {
  it('returns the answers as they are stored', () => {
    expect(
      assertValidAnswers(
        form,
        withYes([{ questionId: 'sq-4', text: 'Tutoring' }]),
      ),
    ).toContainEqual({
      questionId: 'sq-4',
      optionId: null,
      answerText: 'Tutoring',
    });
    expect(assertValidAnswers(form, syntheticAnswers())).toContainEqual({
      questionId: 'sq-1',
      optionId: 'sq-1-always',
      answerText: null,
    });
  });

  it('accepts every required question answered, in any order', () => {
    expect(errorsOf([...syntheticAnswers()].reverse())).toEqual([]);
  });

  it('lets the conditional question go unanswered: it is optional', () => {
    expect(errorsOf(withYes())).toEqual([]);
  });

  it('accepts the conditional question once its condition is met', () => {
    expect(
      errorsOf(withYes([{ questionId: 'sq-4', text: 'Tutoring' }])),
    ).toEqual([]);
  });

  it('rejects the conditional question while its condition is not met', () => {
    const errors = errorsOf([
      ...syntheticAnswers(),
      { questionId: 'sq-4', text: 'Tutoring' },
    ]);

    expect(errors).toEqual([
      'answers.4: "S4" applies only after its condition is met.',
    ]);
  });

  it('requires every visible required question', () => {
    const answers = syntheticAnswers().filter(
      ({ questionId }) => questionId !== 'sq-2',
    );

    expect(errorsOf(answers)).toEqual(['answers: "S2" is required.']);
  });

  it('rejects questions that are not in the form', () => {
    expect(
      errorsOf([
        ...syntheticAnswers(),
        { questionId: 'srq-01', optionId: 'x' },
      ]),
    ).toEqual(['answers.4.questionId: "srq-01" is not in this form.']);
  });

  it('rejects a question answered twice', () => {
    expect(errorsOf([...syntheticAnswers(), syntheticAnswers()[0]!])).toEqual([
      'answers.4.questionId: "S1" is answered twice.',
    ]);
  });

  it('rejects an option of another question', () => {
    const answers = syntheticAnswers().map((answer) =>
      answer.questionId === 'sq-1'
        ? { ...answer, optionId: optionId('sq-2', 'A_LOT') }
        : answer,
    );

    expect(errorsOf(answers)).toEqual([
      'answers.0.optionId: "sq-2-a-lot" is not an option of "S1".',
    ]);
  });

  it('rejects a text for a closed question and an option for an open one', () => {
    const closedWithText = syntheticAnswers().map((answer) =>
      answer.questionId === 'sq-1'
        ? { questionId: 'sq-1', text: 'Always' }
        : answer,
    );

    expect(errorsOf(closedWithText)).toEqual([
      'answers.0: "S1" takes one of its options, not a text.',
    ]);
    expect(
      errorsOf(
        withYes([{ questionId: 'sq-4', optionId: optionId('sq-3', 'YES') }]),
      ),
    ).toEqual(['answers.4: "S4" takes a text, not an option.']);
  });

  it('lists every problem at once, naming codes and never the texts', () => {
    const errors = errorsOf([
      { questionId: 'sq-1', text: 'private words' },
      { questionId: 'sq-9', optionId: 'x' },
    ]);

    expect(errors.length).toBeGreaterThan(2);
    expect(errors.join(' ')).not.toContain('private words');
  });
});
