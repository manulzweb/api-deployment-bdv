import { z } from 'zod';
import { dateInputSchema } from '../../../common/schemas/date.schema.js';
import { reasonSchema } from '../../../common/schemas/text.schema.js';

export const extendDeadlineSchema = z.strictObject({
  newDeadline: dateInputSchema,
  reason: reasonSchema,
});
