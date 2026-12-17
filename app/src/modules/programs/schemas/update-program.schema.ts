import { reasonSchema } from '../../../common/schemas/text.schema.js';
import { createProgramSchema } from './create-program.schema.js';

/** The IES of a program cannot change: its beneficiaries belong to that IES. */
export const updateProgramSchema = createProgramSchema
  .omit({ iesId: true })
  .partial()
  .extend({ reason: reasonSchema.nullable().optional() })
  .refine(
    ({ reason: _reason, ...changes }) =>
      Object.values(changes).some((value) => value !== undefined),
    { message: 'At least one editable field must be provided.' },
  );
