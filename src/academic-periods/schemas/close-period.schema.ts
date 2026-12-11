import { z } from 'zod';
import { reasonSchema } from '../../common/schemas/text.schema.js';

/** The whole body is optional. */
export const closePeriodSchema = z
  .strictObject({ motivo: reasonSchema.nullable().optional() })
  .default({});
