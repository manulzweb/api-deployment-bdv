import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';

export const updateProgramStatusSchema = z.strictObject({
  active: z.boolean(),
  reason: reasonSchema.nullable().optional(),
});
