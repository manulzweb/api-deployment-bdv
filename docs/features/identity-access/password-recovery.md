# Recuperación y definición de contraseña

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

[UC-005](../../use-cases/identity-access/UC-005-request-password-reset.md), [UC-006](../../use-cases/identity-access/UC-006-reset-password.md) · identity-access · Estado: **Parcialmente implementado**. El restablecimiento con token funciona, pero **el enlace que se envía por correo en la recuperación es rechazado con 403** (F-IAM-001).

## Objetivo

Permitir elegir una contraseña nueva con un enlace de un solo uso, sin revelar si un correo está registrado. El mismo `reset-password` sirve para la [invitación](user-management.md) de cuentas nuevas.

## Actores

Titular de la cuenta (anónimo).

## Precondiciones

SMTP configurado (ver [correo](email-delivery.md)); `FRONTEND_URL` (por defecto `http://localhost:5173`) incluido en los orígenes de confianza de better-auth.

## Disparador

`POST /api/v1/auth/forgot-password`.

## Ruta feliz

1. Ruta pública, sin CSRF, límite propio de 3 peticiones por minuto y cliente ([controlador](../../../app/src/modules/password-recovery/password-recovery.controller.ts#L30)).
2. `forgotPasswordSchema` recorta, pasa a minúsculas y valida el correo (objeto estricto).
3. El servicio llama a `auth.api.requestPasswordReset` con `redirectTo = <FRONTEND_URL>/reset-password`; no usa la cabecera `Origin` ([servicio](../../../app/src/modules/password-recovery/password-recovery.service.ts#L34)).
4. Si el usuario existe, better-auth guarda `reset-password:<token>` en `verification` (15 minutos) y llama al gancho registrado por `PasswordResetNotifier`.
5. `MailService.sendPasswordRecoveryEmail` envía el enlace `<BETTER_AUTH_URL>/api/auth/reset-password/<token>?callbackURL=...`.
6. Siempre responde 200 con `If the email is registered, you will receive a recovery link.`
7. Diseño previsto: `GET` del enlace redirige al frontend con `?token=`; el frontend envía `POST /api/v1/auth/reset-password` (5 por minuto).
8. better-auth valida el token, guarda el hash en `account` (crea la cuenta `credential` si no existía) y consume el token en una transacción.
9. `onPasswordReset` registra en la bitácora (`UPDATE`, entidad `User`, motivo `Password reset`). Si falla, solo se registra en el log ([notifier](../../../app/src/modules/password-recovery/password-reset-notifier.ts#L35)).
10. Responde 200 `The password has been reset.`

### Defecto del enlace (F-IAM-001)

El enlace de better-auth ya trae `callbackURL` codificado y [`sendLinkEmail`](../../../app/src/modules/mail/mail.service.ts#L253) le aplica `encodeURI`, que codifica de nuevo los `%`. El `GET` recibe `callbackURL=http%3A%2F%2F...` y responde `403 INVALID_CALLBACK_URL`. Reproducido con better-auth 1.7.30 y adaptador en memoria: enlace original 302, enlace tal como se envía 403. La invitación no se ve afectada (apunta directamente al frontend).

## Flujos alternativos

- Correo no registrado: misma respuesta, sin envío.
- Fallo de SMTP o de better-auth: se registra con `describeError` (sin correos, URL ni token) y se responde igual.
- Contraseña inicial de una cuenta invitada (token de 48 h).
- Rutas nativas `/api/auth/request-password-reset` y `/api/auth/reset-password` siguen activas.

## Flujos de excepción

| Status | Mensaje                                                                                                                                                                          | Condición                                                                        | Origen                                                                                        |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 400    | `The email is not valid`                                                                                                                                                         | correo inválido                                                                  | [schema](../../../app/src/modules/password-recovery/schemas/forgot-password.schema.ts#L8)     |
| 400    | `The token is required` · `The password must have at least 8 characters` · `The password must include an uppercase letter, a lowercase letter, a number and a special character` | cuerpo inválido                                                                  | [schema](../../../app/src/modules/password-recovery/schemas/reset-password.schema.ts#L6)      |
| 400    | `The recovery link is invalid, already used or expired.`                                                                                                                         | cualquier error de better-auth al restablecer (incluye contraseña de más de 128) | [servicio](../../../app/src/modules/password-recovery/password-recovery.service.ts#L59)       |
| 429    | límite de la ruta                                                                                                                                                                | más de 3 o 5 por minuto                                                          | [controlador](../../../app/src/modules/password-recovery/password-recovery.controller.ts#L33) |

## Postcondiciones

Contraseña nueva, token consumido, fila en `audit_logs`. **Las sesiones abiertas no se cierran** (F-IAM-003).

## Contrato de API

### POST /api/v1/auth/forgot-password

Body estricto: `email` (string). Respuestas 200, 400, 429.

```json
{ "email": "user@example.com" }
```

```json
{ "message": "If the email is registered, you will receive a recovery link." }
```

### POST /api/v1/auth/reset-password

Body estricto: `token` (string, mínimo 1) · `newPassword` (mínimo 8, con minúscula, mayúscula, dígito y símbolo). Respuestas 200, 400, 429.

```json
{ "token": "<token>", "newPassword": "<password>" }
```

```json
{ "message": "The password has been reset." }
```

## Reglas de negocio

- BR-IAM-013: respuesta genérica ([servicio](../../../app/src/modules/password-recovery/password-recovery.service.ts#L50)).
- BR-IAM-014: token de recuperación de 15 minutos y un solo uso ([`password-reset.ts`](../../../app/src/config/password-reset.ts#L2)).
- BR-IAM-015: token de invitación de 48 horas ([`password-reset.ts`](../../../app/src/config/password-reset.ts#L9)).
- BR-IAM-016: política de complejidad en `/api/v1/auth/reset-password` ([schema](../../../app/src/modules/password-recovery/schemas/reset-password.schema.ts#L3)).
- BR-IAM-017: 3 solicitudes y 5 restablecimientos por minuto ([controlador](../../../app/src/modules/password-recovery/password-recovery.controller.ts#L33)).
- BR-IAM-018: cada restablecimiento se audita ([notifier](../../../app/src/modules/password-recovery/password-reset-notifier.ts#L37)).

## Componentes involucrados

`PasswordRecoveryController`, `PasswordRecoveryService`, `PasswordResetNotifier`, [`PasswordResetHooks`](../../../app/src/modules/auth/config/password-reset-hooks.ts#L18), `MailService`, `AuditService`.

## Seguridad

- Pública; el límite es por IP (depende de `TRUST_PROXY_HOPS`).
- La política de contraseñas **se puede saltar** con `POST /api/auth/reset-password`, que solo exige 8 caracteres (F-IAM-002, reproducido).
- El envío se espera dentro de la petición: el tiempo de respuesta puede distinguir correos existentes (F-IAM-007, potencial).
- Los tokens pendientes no se invalidan al pedir otro ni al desactivar la cuenta (F-IAM-013).

## Persistencia

`verification` (alta y consumo), `account` (hash), `user` (lectura), `audit_logs` (alta, fuera de la transacción del cambio).

## Diagramas

```mermaid
flowchart LR
  U(["Titular"]) --> A["UC-005 Solicitar recuperacion"]
  U --> B["UC-006 Restablecer contrasena"]
```

```mermaid
sequenceDiagram
  participant C as Cliente
  participant S as RecoveryService
  participant B as BetterAuth
  participant M as MailService
  participant A as AuditService
  C->>S: forgot-password
  S->>B: requestPasswordReset
  B->>M: sendResetPassword
  S-->>C: 200 generico
  C->>S: reset-password con token
  S->>B: resetPassword
  B->>A: onPasswordReset
  S-->>C: 200
```

```mermaid
flowchart TD
  A["reset-password"] --> B{"Cuerpo valido"}
  B -- no --> E["400"]
  B -- si --> C{"Token vigente y sin usar"}
  C -- no --> F["400 enlace invalido"]
  C -- si --> D["Guarda hash y consume token"] --> G["Audita"] --> H["200"]
```

```mermaid
stateDiagram-v2
  [*] --> Vigente
  Vigente --> Consumido : restablecimiento
  Vigente --> Vencido : expira
  Consumido --> [*]
  Vencido --> [*]
```

## Pruebas

- [`password-recovery.e2e-spec.ts`](../../../app/test/password-recovery.e2e-spec.ts): respuesta idéntica, token de un solo uso, datos inválidos. Sustituye `MailService`, por lo que no ejercita `encodeURI`.
- [`users.e2e-spec.ts`](../../../app/test/users.e2e-spec.ts#L172): vencimiento de recuperación e invitación.
- No cubierto: seguir el enlace realmente enviado, revocación de sesiones, rutas nativas, límites 3 y 5 por minuto.
- Recomendado: prueba que capture el `href` del correo y haga el `GET`.

## Trazabilidad

| Comportamiento     | Archivo                                                                                                     | Clase o función        | Evidencia                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------- | ----------------------------- |
| Solicitud genérica | [password-recovery.service.ts](../../../app/src/modules/password-recovery/password-recovery.service.ts#L34) | `requestPasswordReset` | password-recovery.e2e-spec.ts |
| Restablecimiento   | mismo archivo, [L53](../../../app/src/modules/password-recovery/password-recovery.service.ts#L53)           | `resetPassword`        | password-recovery.e2e-spec.ts |
| Correo y auditoría | [password-reset-notifier.ts](../../../app/src/modules/password-recovery/password-reset-notifier.ts#L22)     | `onModuleInit`         | password-recovery.e2e-spec.ts |
