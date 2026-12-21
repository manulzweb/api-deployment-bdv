import type { Readable } from 'node:stream';
import type {
  EvidenceFileFormat,
  EvidenceStatus,
} from '../../common/enums/index.js';

/** A file uploaded as evidence of a beneficiary, stored in its IES folder. */
export interface Evidence {
  id: string;
  beneficiaryId: string;
  iesId: string;
  periodId: string;
  planId?: string | null;
  interviewId?: string | null;
  trackingRecordId?: string | null;
  previousEvidenceId?: string | null;
  reviewComment?: string | null;
  reviewedAt?: Date | null;
  reviewedById?: string | null;
  evidenceType: string;
  description: string | null;
  /** Path inside the storage, "<IES folder>/<file name>". Never sent out. */
  filePath: string;
  fileFormat: EvidenceFileFormat;
  sizeBytes: number;
  /** SHA-256 of the content, in hexadecimal. */
  fileHash: string;
  version: number;
  status: EvidenceStatus;
  uploadedById: string;
  uploadedAt: Date;
}

/** The content of an evidence, ready to stream, with what the response needs. */
export interface EvidenceDownload {
  evidence: Evidence;
  fileName: string;
  mimeType: string;
  content: Readable;
}
