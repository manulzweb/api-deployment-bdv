import { reasonSchema } from '../../common/schemas/text.schema.js';
import { createIesSchema } from './create-ies.schema.js';
import { iesStatusSchema } from './ies-response.schema.js';

export const updateIesSchema = createIesSchema
  .partial()
  .extend({
    estado: iesStatusSchema.optional(),
    motivo: reasonSchema.nullable().optional(),
  })
  .refine(
    ({ motivo: _motivo, ...changes }) =>
      Object.values(changes).some((value) => value !== undefined),
    { message: 'At least one editable field must be provided.' },
  );
