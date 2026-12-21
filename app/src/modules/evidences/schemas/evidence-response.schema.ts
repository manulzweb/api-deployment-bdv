import { z } from 'zod';
import {
  EvidenceFileFormat,
  EvidenceStatus,
} from '../../../common/enums/index.js';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';

/** An evidence without its storage path, which never leaves the API. */
export const evidenceResponseSchema = z.strictObject({
  id: z.uuid(),
  beneficiaryId: z.string().min(1),
  planId: z.string().nullable(),
  interviewId: z.string().nullable(),
  trackingRecordId: z.string().nullable(),
  previousEvidenceId: z.string().nullable(),
  reviewComment: z.string().nullable(),
  reviewedAt: z.iso.datetime().nullable(),
  reviewedById: z.string().nullable(),
  periodId: z.string().min(1),
  evidenceType: z.string().min(1),
  description: z.string().nullable(),
  fileFormat: z.enum(EvidenceFileFormat),
  sizeBytes: z.number().int().min(1),
  fileHash: z.string().length(64),
  version: z.number().int().min(1),
  status: z.enum(EvidenceStatus),
  uploadedById: z.string().min(1),
  uploadedAt: z.iso.datetime(),
});

export const evidenceListResponseSchema = pageResponseSchema(
  evidenceResponseSchema,
);
