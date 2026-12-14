import { describe, expect, it } from 'vitest';
import { syntheticForm } from '../../../../test/fixtures/self-reports.js';
import { selfReportQuestionsSchema } from './self-report-form.schema.js';

const question = (id: string) => ({
  id,
  text: 'Synthetic',
  scale: 'EMOJI',
  required: true,
});

describe('selfReportQuestionsSchema (proposed format)', () => {
  it('accepts the synthetic questions', () => {
    expect(
      selfReportQuestionsSchema.safeParse(syntheticForm().questions).success,
    ).toBe(true);
  });

  it.each([
    ['an empty list', []],
    ['a repeated id', [question('q1'), question('q1')]],
    ['an unknown scale', [{ ...question('q1'), scale: 'STARS' }]],
    ['an unknown property', [{ ...question('q1'), weight: 2 }]],
    ['an id with spaces', [question('q 1')]],
    ['an id longer than 50', [question('q'.repeat(51))]],
    ['an empty text', [{ ...question('q1'), text: '  ' }]],
    ['a text longer than 500', [{ ...question('q1'), text: 't'.repeat(501) }]],
    [
      'more than 100 questions',
      Array.from({ length: 101 }, (_, i) => question(`q${i}`)),
    ],
    ['something that is not a list', { questions: [] }],
  ])('rejects %s', (_case, questions) => {
    expect(selfReportQuestionsSchema.safeParse(questions).success).toBe(false);
  });
});
