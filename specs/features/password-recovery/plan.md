# Plan de recuperación de contraseña

## Componentes

- `PasswordRecoveryController` y `PasswordRecoveryService`.
- `PasswordResetHooks` (en `auth`) y `PasswordResetNotifier`.
- `MailService` en `src/modules/mail`.
- Esquemas `forgot-password`, `reset-password` y `recovery-response`.

## Pasos

1. Delegar en better-auth (`requestPasswordReset`, `resetPassword`).
2. Registrar los hooks: envío del correo y registro en la bitácora.
3. Validar correo y contraseña con Zod.
4. Respuesta genérica para no revelar cuentas.
5. Límite de peticiones con `@Throttle`.
6. Prueba e2e del flujo completo.
