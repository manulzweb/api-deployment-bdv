import { z } from 'zod';

const PASSWORD_POLICY =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;

export const resetPasswordSchema = z.strictObject({
  token: z.string().min(1, 'The token is required'),
  newPassword: z
    .string()
    .min(8, 'The password must have at least 8 characters')
    .regex(
      PASSWORD_POLICY,
      'The password must include an uppercase letter, a lowercase letter, a number and a special character',
    )
    .meta({ example: 'Segura123!' }),
});
