import type { z } from 'zod';
import type { iesResponseSchema } from '../schemas/ies-response.schema.js';

export type IesResponseDto = z.infer<typeof iesResponseSchema>;
