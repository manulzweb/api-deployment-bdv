import type { z } from 'zod';
import type { correctCutoffGradeSchema } from '../schemas/correct-cutoff-grade.schema.js';

export type CorrectCutoffGradeDto = z.infer<typeof correctCutoffGradeSchema>;
