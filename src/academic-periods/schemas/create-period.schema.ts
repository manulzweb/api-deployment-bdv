import { z } from 'zod';
import { dateInputSchema } from '../../common/schemas/date.schema.js';

export const windowLabelSchema = z.strictObject({
  nombre: z.string().trim().min(1).max(150).optional(),
  corteOrden: z.number().int().min(1).optional(),
});

const dateWindowSchema = windowLabelSchema.extend({
  fechaInicio: dateInputSchema,
  fechaFin: dateInputSchema,
});

export const periodCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(30)
  .meta({ example: '2027-01' });

export const createPeriodSchema = z.strictObject({
  codigo: periodCodeSchema,
  fechaInicio: dateInputSchema,
  fechaFin: dateInputSchema,
  fechaCierre: dateInputSchema,
  ventanasCargaCortes: z.array(dateWindowSchema).optional(),
  ventanasAutorreportes: z.array(dateWindowSchema).optional(),
});
