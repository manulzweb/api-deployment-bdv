import { reasonSchema } from '../../../common/schemas/text.schema.js';
import { createPeriodSchema } from './create-period.schema.js';

/** The status is not editable here: it changes through its own endpoints. */
export const updatePeriodSchema = createPeriodSchema
  .partial()
  .extend({ reason: reasonSchema.nullable().optional() })
  .refine(
    ({ reason: _reason, ...changes }) =>
      Object.values(changes).some((value) => value !== undefined),
    { message: 'At least one editable field must be provided.' },
  );
