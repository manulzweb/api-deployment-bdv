import type { z } from 'zod';
import type {
  periodIesConfigResponseSchema,
  periodResponseSchema,
} from '../schemas/period-response.schema.js';

export type PeriodResponseDto = z.infer<typeof periodResponseSchema>;

export type PeriodIesConfigResponseDto = z.infer<
  typeof periodIesConfigResponseSchema
>;
