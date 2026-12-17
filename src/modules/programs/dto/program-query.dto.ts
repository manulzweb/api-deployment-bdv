import type { z } from 'zod';
import type {
  programKpisQuerySchema,
  programQuerySchema,
} from '../schemas/program-query.schema.js';

export type ProgramQueryDto = z.infer<typeof programQuerySchema>;

export type ProgramKpisQueryDto = z.infer<typeof programKpisQuerySchema>;
