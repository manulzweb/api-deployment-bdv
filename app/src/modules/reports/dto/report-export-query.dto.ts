import type { z } from 'zod';
import type { reportExportQuerySchema } from '../schemas/report-export.schema.js';

export type ReportExportQueryDto = z.infer<typeof reportExportQuerySchema>;
