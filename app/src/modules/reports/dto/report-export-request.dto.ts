import type { z } from 'zod';
import type { reportExportRequestSchema } from '../schemas/report-export.schema.js';

export type ReportExportRequestDto = z.infer<typeof reportExportRequestSchema>;
