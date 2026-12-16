import type { z } from 'zod';
import type {
  programKpisSchema,
  programPageSchema,
  programResponseSchema,
} from '../schemas/program-response.schema.js';

export type ProgramResponseDto = z.infer<typeof programResponseSchema>;

export type ProgramPageDto = z.infer<typeof programPageSchema>;

export type ProgramKpisDto = z.infer<typeof programKpisSchema>;
