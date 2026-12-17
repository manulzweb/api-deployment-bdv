import { describe, expect, it } from 'vitest';
import { syntheticForm } from '../../../../test/fixtures/self-reports.js';
import { toPage } from '../../../common/utils/to-page.js';
import {
  selfReportAvailabilityResponseSchema,
  selfReportDetailResponseSchema,
  selfReportPageResponseSchema,
  selfReportResponseSchema,
} from '../schemas/self-report-response.schema.js';
import type {
  SelfReport,
  SelfReportAnswer,
  SelfReportSummary,
  SelfReportView,
} from '../self-reports.types.js';
import { SelfReportMapper } from './self-report.mapper.js';

const report: SelfReport = {
  id: 'r1',
  iesId: 'ies-a',
  beneficiaryId: 'b1',
  periodId: 'p1',
  windowName: 'March',
  formId: 'form-v1',
  trend: 'NEUTRAL',
  submittedAt: new Date('2027-03-10T15:00:00.000Z'),
};
const answers: SelfReportAnswer[] = [
  { questionId: 'sq-1', optionId: 'sq-1-always', answerText: null },
  { questionId: 'sq-4', optionId: null, answerText: 'Tutoring' },
];
const summary: SelfReportSummary = {
  ...report,
  documentNumber: '1000000001',
  fullName: 'Synthetic Student',
  programId: 'program-a',
  iesName: 'Synthetic IES',
  programName: 'Synthetic Program',
};
const detail: SelfReportView = {
  ...summary,
  legacyAnswers: false,
  answers,
  form: syntheticForm(),
  showScores: true,
};
const window = {
  periodId: 'p1',
  windowName: 'March',
  startDate: new Date('2027-03-01T05:00:00.000Z'),
  endDate: new Date('2027-04-01T04:59:59.999Z'),
};

describe('SelfReportMapper', () => {
  it('maps the report just submitted with ISO dates and its answers', () => {
    const response = SelfReportMapper.toResponse({ ...report, answers });

    expect(response).toMatchObject({
      id: 'r1',
      trend: 'NEUTRAL',
      submittedAt: '2027-03-10T15:00:00.000Z',
      answers,
    });
    expect(selfReportResponseSchema.safeParse(response).success).toBe(true);
  });

  it('keeps a null trend null', () => {
    const response = SelfReportMapper.toResponse({
      ...report,
      trend: null,
      answers: [],
    });

    expect(response.trend).toBeNull();
  });

  it('maps the detail with the version answered and its scores for the administrator', () => {
    const response = SelfReportMapper.toDetailResponse(detail);

    expect(response.answers).toEqual(answers);
    expect(response.legacyAnswers).toBe(false);
    expect(response.form?.questions[0]).toMatchObject({
      id: 'sq-1',
      code: 'S1',
      scored: true,
      options: expect.arrayContaining([
        { id: 'sq-1-always', label: 'Siempre', value: 'ALWAYS', score: 4 },
      ]),
    });
    expect(selfReportDetailResponseSchema.safeParse(response).success).toBe(
      true,
    );
  });

  it('maps the detail for the student without any score or band', () => {
    const response = SelfReportMapper.toDetailResponse({
      ...detail,
      showScores: false,
    });

    expect(response.answers).toEqual(answers);
    expect(response.form?.questions).toHaveLength(5);
    expect(response.form?.questions[0]?.options[0]).toEqual({
      id: 'sq-1-always',
      label: 'Siempre',
      value: 'ALWAYS',
    });
    expect(JSON.stringify(response)).not.toMatch(/score|scored|trendBands/);
    expect(selfReportDetailResponseSchema.safeParse(response).success).toBe(
      true,
    );
  });

  it('keeps withheld answers and form null', () => {
    const response = SelfReportMapper.toDetailResponse({
      ...detail,
      answers: null,
      form: null,
    });

    expect(response).toMatchObject({ answers: null, form: null });
    expect(selfReportDetailResponseSchema.safeParse(response).success).toBe(
      true,
    );
  });

  it('maps a page of list rows without answers', () => {
    const response = SelfReportMapper.toPageResponse(
      toPage([summary], 1, { page: 1, limit: 20 }),
    );

    expect(response.data[0]).not.toHaveProperty('answers');
    expect(selfReportPageResponseSchema.safeParse(response).success).toBe(true);
  });

  it('sends the form to answer without any score', () => {
    const response = SelfReportMapper.toAvailabilityResponse({
      status: 'AVAILABLE',
      window,
      form: syntheticForm(),
      submission: null,
    });

    expect(response.form?.questions).toHaveLength(5);
    expect(JSON.stringify(response)).not.toMatch(/score|scored|trendBands/);
    expect(
      selfReportAvailabilityResponseSchema.safeParse(response).success,
    ).toBe(true);
  });

  it('shows only the result of a previous submission', () => {
    const response = SelfReportMapper.toAvailabilityResponse({
      status: 'ALREADY_SUBMITTED',
      window,
      form: null,
      submission: report,
    });

    expect(response.submission).toEqual({
      id: 'r1',
      trend: 'NEUTRAL',
      submittedAt: '2027-03-10T15:00:00.000Z',
    });
    expect(response.form).toBeNull();
  });

  it('maps an availability without a window', () => {
    const response = SelfReportMapper.toAvailabilityResponse({
      status: 'NO_OPEN_WINDOW',
      window: null,
      form: null,
      submission: null,
    });

    expect(response).toEqual({
      status: 'NO_OPEN_WINDOW',
      window: null,
      form: null,
      submission: null,
    });
  });
});
