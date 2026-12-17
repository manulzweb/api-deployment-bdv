import { z } from 'zod';

/**
 * Body of POST /auth/login.
 *
 * Follows the better-auth rules for POST /sign-in/email, so Nest rejects the
 * same requests better-auth would, earlier and with a uniform 400:
 *   - email: better-auth checks it with z.email().
 *   - password: better-auth rejects more than 128 characters (default
 *     maxPasswordLength). The minimum of 8 only applies when creating users.
 *
 * z.object drops unknown fields: a `role` or `iesId` never reaches better-auth.
 */
export const loginSchema = z.object({
  email: z.email().meta({ example: 'operator@ies-a.edu.co' }),
  password: z.string().min(1).max(128).meta({ example: 'SecurePassword123' }),
  rememberMe: z.boolean().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
