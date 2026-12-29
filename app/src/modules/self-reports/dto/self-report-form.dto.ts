import type { z } from 'zod';
import type {
  createSelfReportFormSchema,
  selfReportFormQuerySchema,
} from '../schemas/self-report-form.schema.js';

/** The questions of the bank enabled in a new version. */
export type CreateSelfReportFormDto = z.infer<
  typeof createSelfReportFormSchema
>;

/** The approved scoring sent with a new version. */
export type SelfReportFormScoringDto = NonNullable<
  CreateSelfReportFormDto['scoring']
>;

/** Pagination and the `active` filter of the version list. */
export type SelfReportFormQueryDto = z.infer<typeof selfReportFormQuerySchema>;
