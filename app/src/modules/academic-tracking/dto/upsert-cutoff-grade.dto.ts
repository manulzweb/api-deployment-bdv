import type { z } from 'zod';
import type { upsertCutoffGradeSchema } from '../schemas/upsert-cutoff-grade.schema.js';

export type UpsertCutoffGradeDto = z.infer<typeof upsertCutoffGradeSchema>;
