import { z } from 'zod';

const dependency = z.enum(['up', 'down', 'disabled']);

export const healthResponseSchema = z.strictObject({
  status: z.literal('ok'),
  /** Only in the readiness answer. */
  redis: z.strictObject({ cache: dependency, security: dependency }).optional(),
});
