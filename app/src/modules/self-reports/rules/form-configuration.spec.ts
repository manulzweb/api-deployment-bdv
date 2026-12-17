import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { syntheticBank } from '../../../../test/fixtures/self-reports.js';
import { questionOfOption, selectFormQuestions } from './form-configuration.js';

const bank = syntheticBank();

describe('selectFormQuestions', () => {
  it('takes any subset, in the order of the bank and with its required', () => {
    const questions = selectFormQuestions(['sq-5', 'sq-1'], bank);

    expect(questions.map(({ id, required }) => ({ id, required }))).toEqual([
      { id: 'sq-1', required: true },
      { id: 'sq-5', required: true },
    ]);
  });

  it('copies each question whole: text, options, scores and condition', () => {
    const [question] = selectFormQuestions(['sq-1'], bank);

    expect(question).toEqual(bank[0]);
  });

  it('takes the whole bank', () => {
    expect(
      selectFormQuestions(
        bank.map(({ id }) => id),
        bank,
      ),
    ).toHaveLength(bank.length);
  });

  it('keeps the optional conditional question optional', () => {
    const questions = selectFormQuestions(['sq-3', 'sq-4'], bank);

    expect(questions.map(({ id, required }) => ({ id, required }))).toEqual([
      { id: 'sq-3', required: true },
      { id: 'sq-4', required: false },
    ]);
  });

  it('answers 400 for questions that are not in the bank', () => {
    expect(() => selectFormQuestions(['sq-1', 'missing'], bank)).toThrow(
      BadRequestException,
    );
  });

  it('answers 400 for a conditional question without its parent', () => {
    const failure = (() => {
      try {
        selectFormQuestions(['sq-1', 'sq-4'], bank);
        return null;
      } catch (error) {
        return error;
      }
    })();

    expect(failure).toBeInstanceOf(BadRequestException);
    expect(
      JSON.stringify((failure as BadRequestException).getResponse()),
    ).toContain('\\"S4\\" depends on \\"S3\\"');
  });
});

describe('questionOfOption', () => {
  it('finds the question an option belongs to', () => {
    expect(questionOfOption(bank, 'sq-3-yes')?.id).toBe('sq-3');
    expect(questionOfOption(bank, 'nope')).toBeUndefined();
  });
});
