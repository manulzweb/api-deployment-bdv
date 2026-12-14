import { z } from 'zod';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import {
  answerValueSchema,
  questionIdSchema,
} from './self-report-form.schema.js';

/** Same bound as the questions of a form: one answer per question at most. */
const MAX_ANSWERS = 100;

export const selfReportAnswerSchema = z.strictObject({
  questionId: questionIdSchema,
  value: answerValueSchema,
});

/**
 * Body of a submission. It carries no student, IES, period, window, score or
 * trend: the server takes them from the session, the calendar and its rules.
 * `formId` is the version the student answered, checked against the current one.
 */
export const submitSelfReportSchema = z.strictObject({
  formId: identifierSchema,
  answers: z.array(selfReportAnswerSchema).min(1).max(MAX_ANSWERS),
});
