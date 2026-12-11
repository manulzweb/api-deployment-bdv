import { z } from 'zod';

export const forgotPasswordSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('El correo electrónico no es válido'))
    .meta({ example: 'usuario@ejemplo.com' }),
});
