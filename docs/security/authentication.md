# Autenticación

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

La hace better-auth 1.7.30 (correo y contraseña) más dos capas propias de Nest. Detalle funcional: [sesión](../features/identity-access/session-authentication.md), [recuperación](../features/identity-access/password-recovery.md). Diagrama: [authentication](../diagrams/tecnico/seguridad.md#sesión-inicio-renovación-y-cierre).

## Credenciales

| Aspecto          | Comportamiento                                                                                                                                                     | Código                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Registro público | No (`disableSignUp`)                                                                                                                                               | [`better-auth.config.ts`](../../app/src/modules/auth/config/better-auth.config.ts#L49)                 |
| Alta             | El ADMIN crea la cuenta sin contraseña y se envía un enlace de un solo uso (48 h)                                                                                  | [`password-link-invitation.ts`](../../app/src/modules/users/password-link-invitation.ts)               |
| Almacenamiento   | Hash de better-auth en `account.password` (algoritmo por defecto, scrypt); la API de usuarios no toca esa tabla                                                    | [`better-auth-users.dao.ts`](../../app/src/modules/users/dao/better-auth-users.dao.ts)                 |
| Política         | 8 caracteres con mayúscula, minúscula, número y símbolo **solo** en `/api/v1/auth/reset-password`; las rutas nativas aceptan 8 cualesquiera (F-IAM-002, F-IAM-006) | [`reset-password.schema.ts`](../../app/src/modules/password-recovery/schemas/reset-password.schema.ts) |
| Login            | `email` válido, `password` de 1 a 128; los campos extra se descartan                                                                                               | [`login.schema.ts`](../../app/src/modules/auth/schemas/login.schema.ts)                                |
| Cuenta inactiva  | No puede crear sesión (hook `session.create.before`, falla cerrado)                                                                                                | [`assertActiveAccount`](../../app/src/modules/auth/config/better-auth.config.ts#L112)                  |
| Fuerza bruta     | Solo 100/s por IP en `/api/v1/auth/login`; sin bloqueo (F-IAM-004)                                                                                                 | [`throttle.ts`](../../app/src/config/throttle.ts)                                                      |
| Segundo factor   | No implementado                                                                                                                                                    | -                                                                                                      |

## Verificación por petición

1. **Firma** ([`jwt-signature.provider.ts`](../../app/src/modules/auth/providers/jwt-signature.provider.ts)): solo `EdDSA` (Ed25519), claves de `/api/auth/jwks` leídas en proceso.
2. **Validez:** `iss`, `aud`, `exp`, `iat`, `sub`, `sid`; tolerancia 5 s.
3. **Sesión** ([`authenticated-user.service.ts`](../../app/src/modules/auth/services/authenticated-user.service.ts)): existe, es de `sub` y no venció.
4. **Usuario:** existe, `status = ACTIVE`, rol conocido y alcance coherente.

El rol, el alcance y los permisos salen siempre de la base de datos. El JWT solo identifica.

## Recuperación

- `forgot-password` responde siempre igual y usa `FRONTEND_URL`, no la cabecera `Origin`. 3/min por IP. Posible diferencia de tiempo (F-IAM-007, no medida).
- Token de better-auth en `verification`, un solo uso, 15 minutos. 5/min en `reset-password`.
- El enlace enviado por correo se codifica dos veces y el GET responde 403 (F-IAM-001, reproducido). El enlace de invitación no está afectado.
- Restablecer no revoca sesiones (F-IAM-003) ni hay aviso al usuario; se audita sin IP.
- Los tokens anteriores no se invalidan al emitir otro ni al desactivar la cuenta (F-IAM-013). El cambio de correo de un estudiante sí borra tokens y sesiones ([`revokeCredentials`](../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts)); ver F-SEC-04.

## Secretos y entorno

| Variable             | Uso                                                                                                                                          | Validación al arranque                           |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `BETTER_AUTH_SECRET` | Firma de cookies, cifrado de la clave privada JWKS (comportamiento por defecto del plugin), origen del secreto CSRF si falta `COOKIE_SECRET` | obligatoria, 32 o más                            |
| `COOKIE_SECRET`      | Cookies CSRF                                                                                                                                 | opcional, 32 o más                               |
| `DATABASE_URL`       | Aplicación y better-auth                                                                                                                     | obligatoria                                      |
| `BETTER_AUTH_URL`    | URL pública, `iss` y `aud` por defecto                                                                                                       | obligatoria en producción; no exige https        |
| `TRUSTED_ORIGINS`    | CORS y orígenes de better-auth                                                                                                               | obligatoria en producción; sin `*`               |
| `FRONTEND_URL`       | Enlaces de correo                                                                                                                            | no se exige; por defecto `http://localhost:5173` |
| `SMTP_*` / `MAIL_*`  | Correo, TLS 1.2 o superior                                                                                                                   | `SMTP_HOST` obligatorio en producción            |

No hay un esquema único de validación del entorno (F-SEC-05) ni rotación (F-SEC-09). `.env` está ignorado por git y por Docker; `.env.production` y similares no lo están en git (F-PLT-011). Gitleaks revisa el historial en CI. No se abrió ningún `.env`.

## Eventos

No se registran login, fallos, logout ni tokens rechazados (F-SEC-03).
