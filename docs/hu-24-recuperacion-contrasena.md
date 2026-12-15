# HU-24: Recuperación de contraseña y bitácora de auditoría

## Recuperación de contraseña (`src/modules/password-recovery/`)

Se apoya en la instancia de Better Auth de HU-23: no hay un segundo sistema de tokens.

| Método y ruta                | Acceso  | Comportamiento                                                                                                                   |
| ---------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/forgot-password` | público | Envía un enlace de un solo uso que vence en 15 minutos. Siempre responde lo mismo, exista o no el correo. 3 por minuto.          |
| `POST /auth/reset-password`  | público | Cambia la contraseña con el token del enlace y lo registra en la bitácora. Token inválido, usado o vencido: `400`. 5 por minuto. |

- La contraseña nueva exige 8 caracteres con mayúscula, minúscula, número y carácter especial.
- El enlace apunta a `FRONTEND_URL/reset-password`; nunca se construye con la cabecera `Origin`.
- Los registros nunca incluyen el correo, el enlace ni el token.
- `PasswordResetNotifier` registra en `PasswordResetHooks` el envío del correo (`MailService`) y la auditoría del cambio; Better Auth se crea antes que el contenedor de Nest y los invoca a través de ese objeto.
- Sin `SMTP_HOST` fuera de producción el correo se genera sin enviarse; en producción es obligatorio.

## Bitácora (`src/modules/audit/`)

- Tabla `audit_logs`, solo de inserción: la migración `20261210162233_audit_logs` añade un trigger que rechaza `UPDATE`, `DELETE` y `TRUNCATE`.
- `GET /api/v1/audit-entries` (con `?studentId=` para el historial de un estudiante) exige el permiso `audit-log:view` (ADMIN). Un IES_OPERATOR solo vería su IES.
- Una ruta marcada con `@Auditable({ prismaModel, entity, action })` queda registrada por `AuditInterceptor` cuando termina bien. El valor anterior se lee del modelo Prisma y los datos se limpian de credenciales antes de guardarse (`sanitize-audit-value.ts`).

## Pendiente

- IES y periodos aún guardan en memoria, así que su `AuditLogger` no escribe en esta tabla. Conectarlo cuando tengan tablas en Prisma.
