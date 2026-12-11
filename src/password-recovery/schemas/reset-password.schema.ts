import { z } from 'zod';

const PASSWORD_POLICY =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;

export const resetPasswordSchema = z.strictObject({
  token: z.string().min(1, 'El token es requerido'),
  newPassword: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres')
    .regex(
      PASSWORD_POLICY,
      'La contraseña debe incluir al menos una mayúscula, una minúscula, un número y un carácter especial',
    )
    .meta({ example: 'Segura123!' }),
});
