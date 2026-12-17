import type { z } from 'zod';
import type { submitSelfReportSchema } from '../schemas/submit-self-report.schema.js';

/** Answers sent by the student, with the form version they belong to. */
export type SubmitSelfReportDto = z.infer<typeof submitSelfReportSchema>;
