import { z } from 'zod';
import { identifierSchema } from '../../../common/schemas/text.schema.js';

export const createTrackingRecordSchema = z.strictObject({
  beneficiaryId: identifierSchema,
  periodId: identifierSchema,
});
