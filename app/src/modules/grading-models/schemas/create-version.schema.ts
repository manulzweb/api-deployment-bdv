import { z } from 'zod';
import {
  identifierSchema,
  reasonSchema,
} from '../../../common/schemas/text.schema.js';
export const createVersionSchema = z.strictObject({
  sourceVersionId: identifierSchema,
  reason: reasonSchema,
});
export type CreateVersionDto = z.infer<typeof createVersionSchema>;
