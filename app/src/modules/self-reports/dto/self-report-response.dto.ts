import type { z } from 'zod';
import type {
  selfReportAvailabilityResponseSchema,
  selfReportDetailResponseSchema,
  selfReportFormPageResponseSchema,
  selfReportFormResponseSchema,
  selfReportPageResponseSchema,
  selfReportQuestionPageResponseSchema,
  selfReportQuestionResponseSchema,
  selfReportResponseSchema,
} from '../schemas/self-report-response.schema.js';

export type SelfReportResponseDto = z.infer<typeof selfReportResponseSchema>;
export type SelfReportDetailResponseDto = z.infer<
  typeof selfReportDetailResponseSchema
>;
export type SelfReportPageResponseDto = z.infer<
  typeof selfReportPageResponseSchema
>;
export type SelfReportAvailabilityResponseDto = z.infer<
  typeof selfReportAvailabilityResponseSchema
>;
export type SelfReportQuestionResponseDto = z.infer<
  typeof selfReportQuestionResponseSchema
>;
export type SelfReportQuestionPageResponseDto = z.infer<
  typeof selfReportQuestionPageResponseSchema
>;
export type SelfReportFormResponseDto = z.infer<
  typeof selfReportFormResponseSchema
>;
export type SelfReportFormPageResponseDto = z.infer<
  typeof selfReportFormPageResponseSchema
>;
