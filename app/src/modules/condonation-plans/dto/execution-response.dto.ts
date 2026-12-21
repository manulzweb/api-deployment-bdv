import type { z } from 'zod';
import type { executionResponseSchema } from '../schemas/execution-response.schema.js';

export type ExecutionResponseDto = z.infer<typeof executionResponseSchema>;
