import { z } from 'zod';

const contactDataSchema = z.strictObject({
  nombreContacto: z.string().trim().min(1).max(150).optional(),
  correo: z.email().optional(),
  telefono: z.string().trim().min(1).max(30).optional(),
  direccion: z.string().trim().min(1).max(200).optional(),
  sitioWeb: z.url().optional(),
});

export const createIesSchema = z.strictObject({
  nombre: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .meta({ example: 'Universidad del Atlántico' }),
  nit: z
    .string()
    .overwrite((value) => value.replaceAll(/\s+/g, ''))
    .min(1)
    .max(30)
    .meta({ example: '890102257-3' }),
  datosContacto: contactDataSchema.nullable().optional(),
});
