import { z } from 'zod';
import { createIesSchema } from './create-ies.schema.js';

export const iesStatusSchema = z.enum(['BORRADOR', 'ACTIVA', 'INACTIVA']);

export const iesResponseSchema = createIesSchema.extend({
  id: z.string(),
  datosContacto: createIesSchema.shape.datosContacto.unwrap(),
  estado: iesStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const iesListResponseSchema = z.array(iesResponseSchema);
