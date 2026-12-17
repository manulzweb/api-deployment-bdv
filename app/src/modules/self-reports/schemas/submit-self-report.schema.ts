import { z } from 'zod';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import { MAX_OPEN_ANSWER_LENGTH } from '../self-reports.types.js';

/** The bank has 26 questions; a version cannot ask more than this. */
const MAX_ANSWERS = 100;

/** One answer: the id of an option of a closed question, or a text. */
const submittedAnswerSchema = z.strictObject({
  questionId: identifierSchema,
  optionId: identifierSchema.optional(),
  text: z.string().trim().min(1).max(MAX_OPEN_ANSWER_LENGTH).optional(),
});

/**
 * Body of a submission. It carries no student, IES, period, window, score or
 * trend: the server takes them from the session, the calendar and the
 * scoring of the version. `formId` is the version the student answered,
 * checked against the current one.
 */
export const submitSelfReportSchema = z.strictObject({
  formId: identifierSchema,
  answers: z.array(submittedAnswerSchema).min(1).max(MAX_ANSWERS),
});
