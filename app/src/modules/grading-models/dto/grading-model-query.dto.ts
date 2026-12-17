import type { z } from 'zod';
import type { gradingModelQuerySchema } from '../schemas/grading-model-query.schema.js';

export type GradingModelQueryDto = z.infer<typeof gradingModelQuerySchema>;
