import { z } from 'zod';
import { ReportExportStatus, ReportType } from '../../../common/enums/index.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../../common/schemas/text.schema.js';

const MIN_COHORT_YEAR = 1900;
const MAX_COHORT_YEAR = 9999;

const optionalId = identifierSchema.optional();

/** Body of POST /report-exports: the report and its filters. */
export const reportExportRequestSchema = z.strictObject({
  reportType: z.enum(ReportType),
  periodId: optionalId,
  iesId: optionalId,
  beneficiaryId: optionalId,
  programId: optionalId,
  cohortYear: z
    .number()
    .int()
    .min(MIN_COHORT_YEAR)
    .max(MAX_COHORT_YEAR)
    .optional(),
  sex: z.enum(['FEMALE', 'MALE', 'OTHER', 'NOT_REPORTED']).optional(),
});

/** Query of GET /report-exports. */
export const reportExportQuerySchema = paginationSchema.extend({
  status: z.enum(ReportExportStatus).optional(),
});

/** One export, as the API returns it. */
export const reportExportResponseSchema = z.object({
  id: identifierSchema,
  status: z.enum(ReportExportStatus),
  filters: reportExportRequestSchema,
  rowCount: z.number().nullable(),
  createdAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  fileUrl: z.string().nullable(),
});
