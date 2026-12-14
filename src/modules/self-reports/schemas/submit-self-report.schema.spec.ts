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
    ['submittedAt'],
  ])('rejects a client-provided %s', (field) => {
    expect(parse({ ...body, [field]: 'x' })).toBe(false);
  });

  it.each([
    ['no answers', { ...body, answers: [] }],
    ['no form id', { answers: body.answers }],
    [
      'an answer with an unknown value',
      { ...body, answers: [{ questionId: 'q1', value: 'OFTEN' }] },
    ],
    ['a numeric value', { ...body, answers: [{ questionId: 'q1', value: 3 }] }],
    [
      'an answer with extra fields',
      { ...body, answers: [{ questionId: 'q1', value: 'NEVER', score: 1 }] },
    ],
    [
      'more than 100 answers',
      {
        ...body,
        answers: Array.from({ length: 101 }, (_, i) => ({
          questionId: `q${i}`,
          value: 'NEVER',
        })),
      },
    ],
    ['a form id with surrounding spaces', { ...body, formId: ' form-v1' }],
  ])('rejects %s', (_case, value) => {
    expect(parse(value)).toBe(false);
  });
});
