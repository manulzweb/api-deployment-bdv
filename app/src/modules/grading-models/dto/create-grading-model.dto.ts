import type { z } from 'zod';
import type { createGradingModelSchema } from '../schemas/create-grading-model.schema.js';

export type CreateGradingModelDto = z.infer<typeof createGradingModelSchema>;
