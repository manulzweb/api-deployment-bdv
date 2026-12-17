import { z } from 'zod';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
import {
  SELF_REPORT_RESPONSE_TYPES,
  SELF_REPORT_TRENDS,
} from '../self-reports.types.js';

const trendSchema = z.enum(SELF_REPORT_TRENDS);

const windowResponseSchema = z.strictObject({
  periodId: z.string(),
  windowName: z.string(),
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime(),
});

/** An option as the student sees it: no score. */
const optionResponseSchema = z.strictObject({
  id: z.string(),
  label: z.string(),
  value: z.string(),
});

/** An option as the administrator sees it, with its score (null if none). */
const scoredOptionResponseSchema = optionResponseSchema.extend({
  score: z.number().nullable(),
});

const questionFields = {
  id: z.string(),
  code: z.string(),
  text: z.string(),
  responseType: z.enum(SELF_REPORT_RESPONSE_TYPES),
  required: z.boolean(),
  /** Shown only after this option is chosen; null when always shown. */
  conditionOptionId: z.string().nullable(),
};

/** A question of the bank, for the administrator. */
export const selfReportQuestionResponseSchema = z.strictObject({
  ...questionFields,
  scored: z.boolean(),
  displayOrder: z.number().int(),
  options: z.array(scoredOptionResponseSchema),
});

export const selfReportQuestionPageResponseSchema = pageResponseSchema(
  selfReportQuestionResponseSchema,
);

/** A form version, for the administrator. */
export const selfReportFormResponseSchema = z.strictObject({
  id: z.string(),
  version: z.number().int(),
  active: z.boolean(),
  createdAt: z.iso.datetime(),
  /** False for a version in the old format, which cannot be answered. */
  answerable: z.boolean(),
  /** Whether its scoring can calculate trends. */
  scoringComplete: z.boolean(),
  trendBands: z
    .array(z.strictObject({ trend: trendSchema, minimum: z.number() }))
    .nullable(),
  questions: z.array(
    z.strictObject({
      ...questionFields,
      scored: z.boolean(),
      options: z.array(scoredOptionResponseSchema),
    }),
  ),
});

/** Row of the version list. */
const selfReportFormSummaryResponseSchema = z.strictObject({
  id: z.string(),
  version: z.number().int(),
  active: z.boolean(),
  createdAt: z.iso.datetime(),
  questionCount: z.number().int(),
  answerable: z.boolean(),
  scoringComplete: z.boolean(),
});

export const selfReportFormPageResponseSchema = pageResponseSchema(
  selfReportFormSummaryResponseSchema,
);

/** The form the student answers: questions and options, without scores. */
const studentFormResponseSchema = z.strictObject({
  id: z.string(),
  version: z.number().int(),
  questions: z.array(
    z.strictObject({
      ...questionFields,
      options: z.array(optionResponseSchema),
    }),
  ),
});

/** What the student sees before answering (F8.1, F8.2). */
export const selfReportAvailabilityResponseSchema = z.strictObject({
  status: z.enum([
    'AVAILABLE',
    'NO_OPEN_WINDOW',
    'ALREADY_SUBMITTED',
    'NOT_ELIGIBLE',
    'FORM_NOT_READY',
  ]),
  window: windowResponseSchema.nullable(),
  form: studentFormResponseSchema.nullable(),
  submission: z
    .strictObject({
      id: z.string(),
      trend: trendSchema.nullable(),
      submittedAt: z.iso.datetime(),
    })
    .nullable(),
});

const answerResponseSchema = z.strictObject({
  questionId: z.string(),
  optionId: z.string().nullable(),
  answerText: z.string().nullable(),
});

/** The self-report just submitted. */
export const selfReportResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  windowName: z.string(),
  formId: z.string(),
  trend: trendSchema.nullable(),
  submittedAt: z.iso.datetime(),
  answers: z.array(answerResponseSchema),
});

/**
 * Row of the list (date, student, document, trend, university, program): no
 * answers. The IES and program are the CURRENT ones of the beneficiary; their
 * names are null only if the row no longer exists.
 */
const selfReportSummaryResponseSchema = z.strictObject({
  id: z.string(),
  submittedAt: z.iso.datetime(),
  beneficiaryId: z.string(),
  fullName: z.string(),
  documentNumber: z.string(),
  trend: trendSchema.nullable(),
  iesId: z.string(),
  iesName: z.string().nullable(),
  programId: z.string(),
  programName: z.string().nullable(),
  periodId: z.string(),
  windowName: z.string(),
  formId: z.string(),
});

export const selfReportPageResponseSchema = pageResponseSchema(
  selfReportSummaryResponseSchema,
);

/**
 * Detail of a self-report. `form` (the version answered, with its questions
 * and options) and `answers` are null for the users who may not see the
 * answers. The administrator receives `form` with the scoring (`scored` and
 * each `score`); the student who answered receives it without, as it
 * answered it. `legacyAnswers` marks a row of the old JSON format, whose
 * answers are not itemized.
 */
export const selfReportDetailResponseSchema =
  selfReportSummaryResponseSchema.extend({
    legacyAnswers: z.boolean(),
    form: z
      .union([
        selfReportFormResponseSchema.pick({
          id: true,
          version: true,
          questions: true,
        }),
        studentFormResponseSchema,
      ])
      .nullable(),
    answers: z.array(answerResponseSchema).nullable(),
  });
