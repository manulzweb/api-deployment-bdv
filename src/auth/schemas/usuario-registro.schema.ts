import { z } from 'zod';
import { Rol } from '../constants/roles.constant.js';

/** Un rol conocido del MVP (ver constants/roles.constant.ts). */
export const rolSchema = z.enum(Rol);

/**
 * Fila de `user` leída de la BD, ya validada: el rol debe ser uno de los conocidos.
 * La usa UsuarioAutenticadoService (capa 4) antes de armar el `Usuario`.
 */
export const usuarioRegistroSchema = z.object({
  id: z.string(),
  email: z.string(),
  nombre: z.string(),
  rol: rolSchema,
  iesId: z.string().nullable(),
  estudianteId: z.string().nullable(),
});

export type UsuarioRegistroValido = z.infer<typeof usuarioRegistroSchema>;
