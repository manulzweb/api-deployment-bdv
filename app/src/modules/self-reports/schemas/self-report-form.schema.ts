import { z } from 'zod';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import {
  SELF_REPORT_RESPONSE_TYPES,
  SELF_REPORT_TRENDS,
} from '../self-reports.types.js';

/** The bank has 26 questions; the bound keeps the stored JSON small. */
const MAX_FORM_QUESTIONS = 100;

/** Options of one question: the bank's are at most five. */
const MAX_QUESTION_OPTIONS = 20;

/** `self_report_options.score` is DECIMAL(5,2) and never negative. */
const MAX_OPTION_SCORE = 999.99;

const storedOptionSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  value: z.string().min(1),
  score: z.number().finite().nullable(),
  displayOrder: z.number().int(),
});

/**
 * `self_report_forms.questions` of a version saved by the API: the copy of
 * each bank question as it was when the version was published.
 */
export const storedFormQuestionsSchema = z
  .array(
    z.strictObject({
      questionId: z.string().min(1),
      code: z.string().min(1),
      text: z.string().min(1),
      responseType: z.enum(SELF_REPORT_RESPONSE_TYPES),
      required: z.boolean(),
      scored: z.boolean(),
      displayOrder: z.number().int(),
      conditionOptionId: z.string().min(1).nullable(),
      options: z.array(storedOptionSchema).max(MAX_QUESTION_OPTIONS),
    }),
  )
  .min(1)
  .max(MAX_FORM_QUESTIONS);

export type StoredFormQuestion = z.infer<
  typeof storedFormQuestionsSchema
>[number];

/** `self_report_forms.trend_bands`. */
export const trendBandsSchema = z.array(
  z.strictObject({
    trend: z.enum(SELF_REPORT_TRENDS),
    minimum: z.number().finite(),
  }),
);

/**
 * The approved scoring: the points of the options and the lowest average of
 * each trend. Options left out keep the score they have in the bank.
 */
const formScoringSchema = z.strictObject({
  optionScores: z
    .array(
      z.strictObject({
        optionId: identifierSchema,
        score: z.number().min(0).max(MAX_OPTION_SCORE).multipleOf(0.01),
      }),
    )
    .max(MAX_FORM_QUESTIONS * MAX_QUESTION_OPTIONS)
    .refine(
      (scores) =>
        new Set(scores.map(({ optionId }) => optionId)).size === scores.length,
      { message: 'Each option can be scored only once.' },
    ),
  trendBands: trendBandsSchema.min(1).max(SELF_REPORT_TRENDS.length),
});

/**
 * The questions of the bank the administrator enables in a new version: any
 * subset, at least one, without repetitions. The version copies them from
 * the bank as they are, with their order and `required`. `scoring` also sets
 * the points and the trend bands; without it, the current ones are kept.
 */
export const createSelfReportFormSchema = z.strictObject({
  questionIds: z
    .array(identifierSchema)
    .min(1)
    .max(MAX_FORM_QUESTIONS)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Each question can be enabled only once.',
    }),
  scoring: formScoringSchema.optional(),
});

/** Versions, newest first; `active=true` gives the current one. */
export const selfReportFormQuerySchema = paginationSchema.extend({
  active: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
