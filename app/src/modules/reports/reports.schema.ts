import { z } from 'zod';
import { paginationSchema } from '../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
const reportType = z.enum([
  'COMPLIANCE',
  'GRADES',
  'RISK',
  'CONDONATION_PLANS',
]);
const status = z.enum(['PENDING', 'RUNNING', 'READY', 'FAILED', 'EXPIRED']);
const id = identifierSchema.optional();
export const requestSchema = z.strictObject({
  reportType,
  periodId: id,
  iesId: id,
  beneficiaryId: id,
  programId: id,
  cohortYear: z.number().int().min(1900).max(9999).optional(),
  sex: z.enum(['FEMALE', 'MALE', 'OTHER', 'NOT_REPORTED']).optional(),
});
export const listSchema = paginationSchema.extend({
  status: status.optional(),
});
export const exportSchema = z.object({
  id: identifierSchema,
  status,
  filters: requestSchema,
  rowCount: z.number().nullable(),
  createdAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  fileUrl: z.string().nullable(),
});
export type RequestFilters = z.infer<typeof requestSchema>;
export type ExportQuery = z.infer<typeof listSchema>;
export interface Job {
  id: string;
  status: z.infer<typeof status>;
  filters: RequestFilters;
  rowCount: number | null;
  createdAt: Date;
  finishedAt: Date | null;
}
export interface Lease extends Job {
  owner: string;
  role: string;
  lease: string;
}
