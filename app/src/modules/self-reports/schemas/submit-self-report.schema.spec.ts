import { describe, expect, it } from 'vitest';
import { syntheticAnswers } from '../../../../test/fixtures/self-reports.js';
import { submitSelfReportSchema } from './submit-self-report.schema.js';

const body = { formId: 'form-v1', answers: syntheticAnswers() };
const parse = (value: unknown) =>
  submitSelfReportSchema.safeParse(value).success;

describe('submitSelfReportSchema', () => {
  it('accepts the form id and the answers', () => {
    expect(parse(body)).toBe(true);
  });

  it.each([
    ['beneficiaryId'],
    ['studentId'],
    ['iesId'],
    ['periodId'],
    ['windowName'],
    ['trend'],
    ['score'],
    ['average'],
    ['submittedAt'],
  ])('rejects a client-provided %s', (field) => {
    expect(parse({ ...body, [field]: 'x' })).toBe(false);
  });

  it('accepts an open answer as a trimmed text', () => {
    const parsed = submitSelfReportSchema.parse({
      ...body,
      answers: [{ questionId: 'sq-4', text: '  Tutoring  ' }],
    });

    expect(parsed.answers).toEqual([{ questionId: 'sq-4', text: 'Tutoring' }]);
  });

  it.each([
    ['no answers', { ...body, answers: [] }],
    ['no form id', { answers: body.answers }],
    [
      'the value of an option instead of its id',
      { ...body, answers: [{ questionId: 'q1', value: 'ALWAYS' }] },
    ],
    [
      'a numeric option',
      { ...body, answers: [{ questionId: 'q1', optionId: 3 }] },
    ],
    [
      'an empty text',
      { ...body, answers: [{ questionId: 'q1', text: '   ' }] },
    ],
    [
      'a text longer than 1000 characters',
      { ...body, answers: [{ questionId: 'q1', text: 'a'.repeat(1001) }] },
    ],
    [
      'an answer with a score',
      {
        ...body,
        answers: [{ questionId: 'q1', optionId: 'q1-yes', score: 1 }],
      },
    ],
    [
      'more than 100 answers',
      {
        ...body,
        answers: Array.from({ length: 101 }, (_, i) => ({
          questionId: `q${i}`,
          optionId: 'x',
        })),
      },
    ],
    ['a form id with surrounding spaces', { ...body, formId: ' form-v1' }],
  ])('rejects %s', (_case, value) => {
    expect(parse(value)).toBe(false);
  });
});
