import type { z } from 'zod';
import type { recordExecutionSchema } from '../schemas/record-execution.schema.js';

export type RecordExecutionDto = z.infer<typeof recordExecutionSchema>;
