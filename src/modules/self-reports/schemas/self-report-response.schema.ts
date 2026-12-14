import { z } from 'zod';
import { SELF_REPORT_TRENDS } from '../self-reports.types.js';
import {
  answerValueSchema,
  selfReportQuestionSchema,
} from './self-report-form.schema.js';
import { selfReportAnswerSchema } from './submit-self-report.schema.js';

const selfReportTrendSchema = z.enum(SELF_REPORT_TRENDS);

const windowResponseSchema = z.strictObject({
  periodId: z.string(),
  windowName: z.string(),
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime(),
});

/**
 * A stored self-report. `answers` is null when withheld: provisionally only
 * the student who answered receives them.
 */
export const selfReportResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  windowName: z.string(),
  formId: z.string(),
  answers: z.array(selfReportAnswerSchema).nullable(),
  trend: selfReportTrendSchema.nullable(),
  submittedAt: z.iso.datetime(),
});

/** Row of the list: the answers stay out because they are well-being data. */
export const selfReportSummaryResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  beneficiaryId: z.string(),
  documentNumber: z.string(),
  fullName: z.string(),
  programId: z.string(),
  periodId: z.string(),
  windowName: z.string(),
  formId: z.string(),
  trend: selfReportTrendSchema.nullable(),
  submittedAt: z.iso.datetime(),
});

export const selfReportPageResponseSchema = z.strictObject({
  data: z.array(selfReportSummaryResponseSchema),
  meta: z.strictObject({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
    hasNext: z.boolean(),
    hasPrev: z.boolean(),
  }),
});

/** What the student sees before answering (F8.1, F8.2). */
export const selfReportAvailabilityResponseSchema = z.strictObject({
  status: z.enum([
    'AVAILABLE',
    'NO_OPEN_WINDOW',
    'ALREADY_SUBMITTED',
    'NOT_ELIGIBLE',
  ]),
  window: windowResponseSchema.nullable(),
  submission: z
    .strictObject({
      id: z.string(),
      trend: selfReportTrendSchema.nullable(),
      submittedAt: z.iso.datetime(),
    })
    .nullable(),
});

/** The form version to answer, with the options of each scale. */
export const selfReportFormResponseSchema = z.strictObject({
  id: z.string(),
  version: z.number().int(),
  window: windowResponseSchema,
  questions: z.array(
    selfReportQuestionSchema.extend({ options: z.array(answerValueSchema) }),
  ),
});
