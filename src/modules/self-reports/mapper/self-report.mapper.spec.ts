import { describe, expect, it } from 'vitest';
import {
  syntheticAnswers,
  syntheticForm,
} from '../../../../test/fixtures/self-reports.js';
import { toPage } from '../../../common/utils/to-page.js';
import {
  selfReportAvailabilityResponseSchema,
  selfReportFormResponseSchema,
  selfReportPageResponseSchema,
  selfReportResponseSchema,
} from '../schemas/self-report-response.schema.js';
import type { SelfReport, SelfReportSummary } from '../self-reports.types.js';
import { SelfReportMapper } from './self-report.mapper.js';

const withoutAnswers = {
  id: 'r1',
  iesId: 'ies-a',
  beneficiaryId: 'b1',
  periodId: 'p1',
  windowName: 'March',
  formId: 'form-v1',
  trend: 'NEUTRAL' as const,
  submittedAt: new Date('2027-03-10T15:00:00.000Z'),
};
const report: SelfReport = { ...withoutAnswers, answers: syntheticAnswers() };
const summary: SelfReportSummary = {
  ...withoutAnswers,
  documentNumber: '1000000001',
  fullName: 'Synthetic Student',
  programId: 'program-a',
};
const window = {
  periodId: 'p1',
  windowName: 'March',
  startDate: new Date('2027-03-01T05:00:00.000Z'),
  endDate: new Date('2027-04-01T04:59:59.999Z'),
};

describe('SelfReportMapper', () => {
  it('maps a report with ISO dates and answers', () => {
    const response = SelfReportMapper.toResponse(report);

    expect(response).toEqual({
      ...withoutAnswers,
      answers: syntheticAnswers(),
      submittedAt: '2027-03-10T15:00:00.000Z',
    });
    expect(selfReportResponseSchema.safeParse(response).success).toBe(true);
  });

  it('keeps a null trend of an old row as null', () => {
    const response = SelfReportMapper.toResponse({ ...report, trend: null });
    expect(response.trend).toBeNull();
    expect(selfReportResponseSchema.safeParse(response).success).toBe(true);
  });

  it('keeps withheld answers as null', () => {
    const response = SelfReportMapper.toResponse({ ...report, answers: null });
    expect(response.answers).toBeNull();
    expect(response.trend).toBe('NEUTRAL');
    expect(selfReportResponseSchema.safeParse(response).success).toBe(true);
  });

  it('drops fields that are not part of the response', () => {
    const response = SelfReportMapper.toResponse({
      ...report,
      internal: 'x',
    } as SelfReport);
    expect(response).not.toHaveProperty('internal');
  });

  it('maps list pages without answers, empty or not', () => {
    const page = SelfReportMapper.toPageResponse(
      toPage([summary], 1, { page: 1, limit: 20 }),
    );
    const empty = SelfReportMapper.toPageResponse(
      toPage([], 0, { page: 1, limit: 20 }),
    );

    expect(page.data[0]).not.toHaveProperty('answers');
    expect(page.data[0]?.submittedAt).toBe('2027-03-10T15:00:00.000Z');
    expect(selfReportPageResponseSchema.safeParse(page).success).toBe(true);
    expect(empty).toEqual({
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
      },
    });
    expect(selfReportPageResponseSchema.safeParse(empty).success).toBe(true);
  });

  it('shows only the result of a previous submission in the availability', () => {
    const response = SelfReportMapper.toAvailabilityResponse({
      status: 'ALREADY_SUBMITTED',
      window,
      submission: report,
    });

    expect(response).toEqual({
      status: 'ALREADY_SUBMITTED',
      window: {
        periodId: 'p1',
        windowName: 'March',
        startDate: '2027-03-01T05:00:00.000Z',
        endDate: '2027-04-01T04:59:59.999Z',
      },
      submission: {
        id: 'r1',
        trend: 'NEUTRAL',
        submittedAt: '2027-03-10T15:00:00.000Z',
      },
    });
    expect(
      selfReportAvailabilityResponseSchema.safeParse(response).success,
    ).toBe(true);
  });

  it('maps a closed availability with nulls', () => {
    const response = SelfReportMapper.toAvailabilityResponse({
      status: 'NO_OPEN_WINDOW',
      window: null,
      submission: null,
    });
    expect(response).toEqual({
      status: 'NO_OPEN_WINDOW',
      window: null,
      submission: null,
    });
    expect(
      selfReportAvailabilityResponseSchema.safeParse(response).success,
    ).toBe(true);
  });

  it('maps the form with the options of each scale and no internal fields', () => {
    const response = SelfReportMapper.toFormResponse(syntheticForm(), window);

    expect(response.questions[0]?.options).toEqual([
      'ALWAYS',
      'FREQUENTLY',
      'SOMETIMES',
      'NEVER',
    ]);
    expect(response.questions[1]?.options).toEqual([
      'LEVEL_1',
      'LEVEL_2',
      'LEVEL_3',
      'LEVEL_4',
      'LEVEL_5',
    ]);
    expect(response).not.toHaveProperty('active');
    expect(response).not.toHaveProperty('createdAt');
    expect(selfReportFormResponseSchema.safeParse(response).success).toBe(true);
  });
});
