import type { z } from 'zod';
import type { reviewEvidenceSchema } from '../schemas/review-evidence.schema.js';

export type ReviewEvidenceDto = z.infer<typeof reviewEvidenceSchema>;
