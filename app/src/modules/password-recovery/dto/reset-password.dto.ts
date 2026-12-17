import type { z } from 'zod';
import type { resetPasswordSchema } from '../schemas/reset-password.schema.js';

export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;
