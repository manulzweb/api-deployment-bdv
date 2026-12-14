import type { z } from 'zod';
import type { healthResponseSchema } from '../schemas/health-response.schema.js';

export type HealthResponseDto = z.infer<typeof healthResponseSchema>;
