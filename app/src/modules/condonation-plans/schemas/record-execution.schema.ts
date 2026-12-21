import { z } from 'zod';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import { hoursSchema } from './hours.schema.js';

/** An activity the beneficiary carried out (F9 step 6). */
export const recordExecutionSchema = z.strictObject({
  planActivityId: identifierSchema,
  executedOn: z.iso.date(),
  hours: hoursSchema,
  description: z.string().trim().min(1).max(2000),
});
