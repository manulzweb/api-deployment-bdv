import type { z } from 'zod';
import type { evidenceQuerySchema } from '../schemas/evidence-query.schema.js';

export type EvidenceQueryDto = z.infer<typeof evidenceQuerySchema>;
