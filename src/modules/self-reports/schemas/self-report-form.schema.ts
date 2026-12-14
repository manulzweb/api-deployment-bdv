import { z } from 'zod';
import { EMOJI_LEVELS, FREQUENCY_OPTIONS } from '../self-reports.types.js';

/**
 * PROPOSED format of `self_report_forms.questions`; no official format exists
 * yet. The limits keep the stored JSON bounded.
 */
const MAX_QUESTIONS = 100;
const MAX_QUESTION_ID_LENGTH = 50;
const MAX_QUESTION_TEXT_LENGTH = 500;
const QUESTION_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

export const questionIdSchema = z
  .string()
  .min(1)
  .max(MAX_QUESTION_ID_LENGTH)
  .regex(QUESTION_ID_PATTERN, 'Use letters, digits, "_" or "-".');

const questionScaleSchema = z.enum(['FREQUENCY', 'EMOJI']);

export const answerValueSchema = z.enum([
  ...FREQUENCY_OPTIONS,
  ...EMOJI_LEVELS,
]);

export const selfReportQuestionSchema = z.strictObject({
  id: questionIdSchema,
  text: z.string().trim().min(1).max(MAX_QUESTION_TEXT_LENGTH),
  scale: questionScaleSchema,
  required: z.boolean(),
});

/** Questions of a form version: at least one, with unique identifiers. */
export const selfReportQuestionsSchema = z
  .array(selfReportQuestionSchema)
  .min(1)
  .max(MAX_QUESTIONS)
  .refine(
    (questions) =>
      new Set(questions.map(({ id }) => id)).size === questions.length,
    { message: 'Question identifiers must be unique.' },
  );

/** Values each scale accepts. */
export const SCALE_OPTIONS = {
  FREQUENCY: FREQUENCY_OPTIONS,
  EMOJI: EMOJI_LEVELS,
} as const;
