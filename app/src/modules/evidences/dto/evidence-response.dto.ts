import type { z } from 'zod';
import type {
  evidenceListResponseSchema,
  evidenceResponseSchema,
} from '../schemas/evidence-response.schema.js';

export type EvidenceResponseDto = z.infer<typeof evidenceResponseSchema>;
export type EvidenceListResponseDto = z.infer<
  typeof evidenceListResponseSchema
>;
