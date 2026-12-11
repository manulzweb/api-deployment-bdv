import { z } from 'zod';
import { periodCodeSchema, windowLabelSchema } from './create-period.schema.js';

const dateWindowResponseSchema = windowLabelSchema.extend({
  fechaInicio: z.iso.datetime(),
  fechaFin: z.iso.datetime(),
});

export const periodStatusSchema = z.enum(['PROGRAMADO', 'ABIERTO', 'CERRADO']);

export const periodResponseSchema = z.strictObject({
  id: z.string(),
  codigo: periodCodeSchema,
  fechaInicio: z.iso.datetime(),
  fechaFin: z.iso.datetime(),
  fechaCierre: z.iso.datetime(),
  ventanasCargaCortes: z.array(dateWindowResponseSchema),
  ventanasAutorreportes: z.array(dateWindowResponseSchema),
  estado: periodStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const periodListResponseSchema = z.array(periodResponseSchema);

export const periodIesConfigResponseSchema = z.strictObject({
  id: z.string(),
  periodoId: z.string(),
  iesId: z.string(),
  fechaLimiteExtendida: z.iso.datetime().nullable(),
  motivoAmpliacion: z.string().nullable(),
  cerrado: z.boolean(),
  fechaCierreIes: z.iso.datetime().nullable(),
  motivoCierre: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
