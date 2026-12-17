import { z } from 'zod';
import { SELF_REPORT_TRENDS } from '../self-reports.types.js';

/**
 * A list, export or detail row of `public.v_self_reports` joined with the
 * beneficiary, its IES and its program. Parsing it avoids trusting a raw
 * query with a cast.
 */
export const selfReportSummaryRowSchema = z.object({
  id: z.string().min(1),
  ies_id: z.string().min(1),
  beneficiary_id: z.string().min(1),
  period_id: z.string().min(1),
  window_name: z.string().min(1),
  form_id: z.string().min(1),
  // The view casts USER-DEFINED columns to text.
  trend: z.enum(SELF_REPORT_TRENDS).nullable(),
  submitted_at: z.date(),
  document_number: z.string(),
  full_name: z.string(),
  program_id: z.string(),
  // LEFT JOINs: null only if the IES or program row is gone.
  ies_name: z.string().nullable(),
  program_name: z.string().nullable(),
});

/** The detail adds whether the row keeps old JSON answers. */
export const selfReportDetailRowSchema = selfReportSummaryRowSchema.extend({
  has_legacy_answers: z.boolean(),
});

export type SelfReportSummaryRow = z.infer<typeof selfReportSummaryRowSchema>;
