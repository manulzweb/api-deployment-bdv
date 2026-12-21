import { z } from 'zod';
import { planProgressSchema } from './plan-response.schema.js';

/** A recorded execution and the plan progress after it. */
export const executionResponseSchema = z.strictObject({
  id: z.string().min(1),
  planId: z.string().min(1),
  planActivityId: z.string().min(1),
  executedOn: z.iso.date(),
  hours: z.number().positive(),
  description: z.string(),
  createdAt: z.iso.datetime(),
  progress: planProgressSchema,
});
