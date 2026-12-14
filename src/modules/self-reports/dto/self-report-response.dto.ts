import type { z } from 'zod';
import type {
  selfReportAvailabilityResponseSchema,
  selfReportFormResponseSchema,
  selfReportPageResponseSchema,
  selfReportResponseSchema,
  selfReportSummaryResponseSchema,
} from '../schemas/self-report-response.schema.js';

export type SelfReportResponseDto = z.infer<typeof selfReportResponseSchema>;

export type SelfReportSummaryResponseDto = z.infer<
  typeof selfReportSummaryResponseSchema
>;

export type SelfReportPageResponseDto = z.infer<
  typeof selfReportPageResponseSchema
>;

export type SelfReportAvailabilityResponseDto = z.infer<
  typeof selfReportAvailabilityResponseSchema
>;

export type SelfReportFormResponseDto = z.infer<
  typeof selfReportFormResponseSchema
>;
