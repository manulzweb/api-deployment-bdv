import { z } from 'zod';
import { SELF_REPORT_TRENDS } from '../self-reports.types.js';

/** Columns shared by every read of `public.v_self_reports`. */
const reportColumns = {
  id: z.string().min(1),
  ies_id: z.string().min(1),
  beneficiary_id: z.string().min(1),
  period_id: z.string().min(1),
  window_name: z.string().min(1),
  form_id: z.string().min(1),
  // The view casts USER-DEFINED columns to text.
  trend: z.enum(SELF_REPORT_TRENDS).nullable(),
  submitted_at: z.date(),
};

/**
 * A full row of `public.v_self_reports`. Parsing it avoids trusting a raw
 * query with a cast; the answers are checked separately by the DAO.
 */
export const selfReportRowSchema = z.object({
  ...reportColumns,
  answers: z.unknown(),
});

/** A list row: the report without answers, plus the beneficiary data to filter on. */
export const selfReportSummaryRowSchema = z.object({
  ...reportColumns,
  document_number: z.string(),
  full_name: z.string(),
  program_id: z.string(),
});

export type SelfReportRow = z.infer<typeof selfReportRowSchema>;
export type SelfReportSummaryRow = z.infer<typeof selfReportSummaryRowSchema>;
