import { describe, expect, it } from 'vitest';
import {
  syntheticBank,
  syntheticForm,
} from '../../../../test/fixtures/self-reports.js';
import { toPage } from '../../../common/utils/to-page.js';
import {
  selfReportFormPageResponseSchema,
  selfReportFormResponseSchema,
  selfReportQuestionPageResponseSchema,
} from '../schemas/self-report-response.schema.js';
import { SelfReportFormMapper } from './self-report-form.mapper.js';

describe('SelfReportFormMapper', () => {
  it('maps the bank with the options and their scores', () => {
    const response = SelfReportFormMapper.toQuestionPageResponse(
      toPage(syntheticBank(), 5, { page: 1, limit: 20 }),
    );

    expect(response.data[3]).toMatchObject({
      id: 'sq-4',
      responseType: 'OPEN_TEXT',
      scored: false,
      required: false,
      conditionOptionId: 'sq-3-yes',
      options: [],
    });
    expect(
      selfReportQuestionPageResponseSchema.safeParse(response).success,
    ).toBe(true);
  });

  it('maps a version that can calculate trends', () => {
    const response = SelfReportFormMapper.toFormResponse(syntheticForm());

    expect(response).toMatchObject({
      answerable: true,
      scoringComplete: true,
      createdAt: '2027-01-01T00:00:00.000Z',
    });
    expect(response.trendBands).toHaveLength(4);
    expect(selfReportFormResponseSchema.safeParse(response).success).toBe(true);
  });

  it('flags a version without approved scores', () => {
    const response = SelfReportFormMapper.toFormResponse(
      syntheticForm({ questions: syntheticBank({ scored: false }) }),
    );

    expect(response.scoringComplete).toBe(false);
    expect(response.questions[0]?.options[0]?.score).toBeNull();
  });

  it('flags a legacy version as not answerable', () => {
    const response = SelfReportFormMapper.toFormPageResponse(
      toPage([syntheticForm({ legacy: true, questions: [] })], 1, {
        page: 1,
        limit: 20,
      }),
    );

    expect(response.data[0]).toMatchObject({
      answerable: false,
      scoringComplete: false,
      questionCount: 0,
    });
    expect(selfReportFormPageResponseSchema.safeParse(response).success).toBe(
      true,
    );
  });
});
