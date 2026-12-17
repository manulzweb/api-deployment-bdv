import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';

/** The whole body is optional. */
export const closePeriodSchema = z
  .strictObject({ reason: reasonSchema.nullable().optional() })
  .default({});
