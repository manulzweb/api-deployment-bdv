import type { z } from 'zod';
import type { uploadEvidenceSchema } from '../schemas/upload-evidence.schema.js';

export type UploadEvidenceDto = z.infer<typeof uploadEvidenceSchema>;
