import { z } from 'zod';

/**
 * Body de POST /auth/login.
 *
 * Sigue las reglas de better-auth para POST /sign-in/email, así Nest rechaza
 * lo mismo que rechazaría better-auth, pero antes y con un 400 uniforme:
 *   - email: better-auth lo revisa con z.email().
 *   - password: better-auth rechaza más de 128 caracteres (maxPasswordLength por
 *     defecto). El mínimo de 8 solo aplica al registrar usuarios, no al login.
 *
 * z.object descarta los campos que no están aquí: si llega `role`, `iesId` u
 * otro campo, no se le pasa a better-auth.
 */
export const loginSchema = z.object({
  email: z.email().meta({ example: 'op@ies-a.edu.co' }),
  password: z.string().min(1).max(128).meta({ example: 'ClaveSegura123' }),
  rememberMe: z.boolean().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
