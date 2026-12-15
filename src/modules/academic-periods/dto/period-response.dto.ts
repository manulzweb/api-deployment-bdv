import type { z } from 'zod';
import type {
  periodIesConfigResponseSchema,
  periodListResponseSchema,
  periodResponseSchema,
} from '../schemas/period-response.schema.js';

export type PeriodResponseDto = z.infer<typeof periodResponseSchema>;

export type PeriodListResponseDto = z.infer<typeof periodListResponseSchema>;

export type PeriodIesConfigResponseDto = z.infer<
  typeof periodIesConfigResponseSchema
>;
