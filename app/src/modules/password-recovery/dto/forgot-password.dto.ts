import type { z } from 'zod';
import type { forgotPasswordSchema } from '../schemas/forgot-password.schema.js';

export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;
