import type { Page } from '../../../common/dto/page.js';
import type {
  EvidenceListResponseDto,
  EvidenceResponseDto,
} from '../dto/evidence-response.dto.js';
import type { Evidence } from '../evidences.types.js';

/** Maps evidences to response DTOs; the storage path is left out. */
export const EvidenceMapper = {
  toResponse(evidence: Evidence): EvidenceResponseDto {
    return {
      id: evidence.id,
      beneficiaryId: evidence.beneficiaryId,
      planId: evidence.planId ?? null,
      interviewId: evidence.interviewId ?? null,
      trackingRecordId: evidence.trackingRecordId ?? null,
      previousEvidenceId: evidence.previousEvidenceId ?? null,
      reviewComment: evidence.reviewComment ?? null,
      reviewedAt: evidence.reviewedAt?.toISOString() ?? null,
      reviewedById: evidence.reviewedById ?? null,
      periodId: evidence.periodId,
      evidenceType: evidence.evidenceType,
      description: evidence.description,
      fileFormat: evidence.fileFormat,
      sizeBytes: evidence.sizeBytes,
      fileHash: evidence.fileHash,
      version: evidence.version,
      status: evidence.status,
      uploadedById: evidence.uploadedById,
      uploadedAt: evidence.uploadedAt.toISOString(),
    };
  },

  toListResponse({ data, meta }: Page<Evidence>): EvidenceListResponseDto {
    return {
      data: data.map((evidence) => EvidenceMapper.toResponse(evidence)),
      meta,
    };
  },
};
