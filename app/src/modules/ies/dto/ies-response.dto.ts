import type { z } from 'zod';
import type {
  iesListResponseSchema,
  iesResponseSchema,
  ownIesResponseSchema,
} from '../schemas/ies-response.schema.js';

export type IesResponseDto = z.infer<typeof iesResponseSchema>;

export type IesListResponseDto = z.infer<typeof iesListResponseSchema>;

export type OwnIesResponseDto = z.infer<typeof ownIesResponseSchema>;
