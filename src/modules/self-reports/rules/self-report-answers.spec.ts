import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  syntheticAnswers,
  syntheticForm,
} from '../../../../test/fixtures/self-reports.js';
import type { SelfReportAnswer } from '../self-reports.types.js';
import { assertValidAnswers } from './self-report-answers.js';

const { questions } = syntheticForm();

const errorsOf = (answers: SelfReportAnswer[]): string[] => {
  try {
    assertValidAnswers(questions, answers);
    return [];
  } catch (error) {
    if (!(error instanceof BadRequestException)) throw error;
    return (error.getResponse() as { message: string[] }).message;
  }
};

describe('assertValidAnswers', () => {
  it('accepts the required answers, with or without the optional one', () => {
    expect(errorsOf(syntheticAnswers())).toEqual([]);
    expect(
      errorsOf([
        ...syntheticAnswers(),
        { questionId: 'q-optional', value: 'NEVER' },
      ]),
    ).toEqual([]);
  });

  it('rejects a question that is not in the form', () => {
    expect(
      errorsOf([
        ...syntheticAnswers(),
        { questionId: 'q-unknown', value: 'NEVER' },
      ]),
    ).toEqual(['answers.2.questionId: "q-unknown" is not in this form.']);
  });

  it('rejects a question answered twice', () => {
    expect(
      errorsOf([
        ...syntheticAnswers(),
        { questionId: 'q-frequency', value: 'ALWAYS' },
      ]),
    ).toEqual(['answers.2.questionId: "q-frequency" is answered twice.']);
  });

  it('rejects a value of the other scale', () => {
    expect(
      errorsOf([
        { questionId: 'q-frequency', value: 'LEVEL_1' },
        { questionId: 'q-emoji', value: 'ALWAYS' },
      ]),
    ).toEqual([
      'answers.0.value: "LEVEL_1" is not an option of "q-frequency".',
      'answers.1.value: "ALWAYS" is not an option of "q-emoji".',
    ]);
  });

  it('lists every required question left unanswered', () => {
    expect(errorsOf([{ questionId: 'q-optional', value: 'NEVER' }])).toEqual([
      'answers: "q-frequency" is required.',
      'answers: "q-emoji" is required.',
    ]);
  });

  it('never copies the question text into the messages', () => {
    const messages = errorsOf([
      { questionId: 'q-frequency', value: 'LEVEL_1' },
      { questionId: 'q-unknown', value: 'NEVER' },
    ]);

    expect(messages.length).toBeGreaterThan(0);
    for (const message of messages) {
      expect(message).not.toMatch(/Synthetic question/);
    }
  });
});
