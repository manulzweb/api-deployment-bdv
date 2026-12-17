import type { z } from 'zod';
import type {
  periodIesConfigListResponseSchema,
  periodIesConfigResponseSchema,
  periodListResponseSchema,
  periodResponseSchema,
} from '../schemas/period-response.schema.js';

export type PeriodResponseDto = z.infer<typeof periodResponseSchema>;

export type PeriodListResponseDto = z.infer<typeof periodListResponseSchema>;

export type PeriodIesConfigListResponseDto = z.infer<
  typeof periodIesConfigListResponseSchema
>;

export type PeriodIesConfigResponseDto = z.infer<
  typeof periodIesConfigResponseSchema
>;
