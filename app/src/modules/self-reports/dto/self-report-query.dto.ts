import type { z } from 'zod';
import type {
  selfReportExportQuerySchema,
  selfReportQuerySchema,
} from '../schemas/self-report-query.schema.js';

/** Filters and pagination of the self-report list. */
export type SelfReportQueryDto = z.infer<typeof selfReportQuerySchema>;

/** Filters of the self-report export. */
export type SelfReportExportQueryDto = z.infer<
  typeof selfReportExportQuerySchema
>;
