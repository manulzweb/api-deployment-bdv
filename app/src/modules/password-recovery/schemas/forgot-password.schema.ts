import { z } from 'zod';

export const forgotPasswordSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('The email is not valid'))
    .meta({ example: 'user@example.com' }),
});
