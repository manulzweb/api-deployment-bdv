import type { z } from 'zod';
import type { selfReportQuerySchema } from '../schemas/self-report-query.schema.js';

/** Filters and pagination of the self-report list. */
export type SelfReportQueryDto = z.infer<typeof selfReportQuerySchema>;
