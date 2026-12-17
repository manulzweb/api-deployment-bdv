import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';

export const returnTrackingRecordSchema = z.strictObject({
  reason: reasonSchema,
});
