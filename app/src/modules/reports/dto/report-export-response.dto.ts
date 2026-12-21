import type { z } from 'zod';
import type { reportExportResponseSchema } from '../schemas/report-export.schema.js';

export type ReportExportResponseDto = z.infer<
  typeof reportExportResponseSchema
>;
