import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';
const months = z.int().min(1).max(12);
export const frequencySchema = z.strictObject({ months, reason: reasonSchema });
export type FrequencyDto = z.infer<typeof frequencySchema>;
export const frequencyResponseSchema = z.object({
  months: months.nullable(),
  cycle: z.int().positive().nullable(),
});
