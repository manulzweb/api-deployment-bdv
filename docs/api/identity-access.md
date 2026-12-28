# API — identity-access

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

| Método | Ruta                                | Permiso               | Códigos                           | Contrato                                                                                                 |
| ------ | ----------------------------------- | --------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------- |
| POST   | `/api/v1/auth/login`                | público               | 200, 400, 401, 429                | [Iniciar sesión](../features/identity-access/session-authentication.md#post-apiv1authlogin)              |
| POST   | `/api/v1/auth/refresh`              | público               | 200, 401, 429                     | [Emitir JWT](../features/identity-access/session-authentication.md#post-apiv1authrefresh)                |
| POST   | `/api/v1/auth/logout`               | público               | 204, 429                          | [Cerrar sesión](../features/identity-access/session-authentication.md#post-apiv1authlogout)              |
| GET    | `/api/v1/auth/me`                   | cualquier autenticado | 200, 401, 429                     | [Usuario actual](../features/identity-access/access-control.md#get-apiv1authme)                          |
| GET    | `/api/v1/auth/sessions`             | cualquier autenticado | 200, 400, 401, 429                | [Mis sesiones](../features/identity-access/session-authentication.md#sesiones-propias)                   |
| POST   | `/api/v1/auth/sessions/{id}/revoke` | cualquier autenticado | 204, 400, 401, 403, 404, 429      | [Mis sesiones](../features/identity-access/session-authentication.md#sesiones-propias)                   |
| POST   | `/api/v1/auth/logout-others`        | cualquier autenticado | 200, 401, 403, 429                | [Mis sesiones](../features/identity-access/session-authentication.md#sesiones-propias)                   |
| POST   | `/api/v1/auth/forgot-password`      | público               | 200, 400, 429                     | [Solicitar recuperación](../features/identity-access/password-recovery.md#post-apiv1authforgot-password) |
| POST   | `/api/v1/auth/reset-password`       | público               | 200, 400, 429                     | [Restablecer contraseña](../features/identity-access/password-recovery.md#post-apiv1authreset-password)  |
| POST   | `/api/v1/users`                     | users:manage          | 201, 400, 401, 403, 409, 429      | [Crear usuario](../features/identity-access/user-management.md#post-apiv1users)                          |
| GET    | `/api/v1/users`                     | users:manage          | 200, 400, 401, 403, 429           | [Listar usuarios](../features/identity-access/user-management.md#get-apiv1users)                         |
| GET    | `/api/v1/users/{id}`                | users:manage          | 200, 400, 401, 403, 404, 429      | [Consultar usuario](../features/identity-access/user-management.md#get-apiv1usersid)                     |
| PATCH  | `/api/v1/users/{id}`                | users:manage          | 200, 400, 401, 403, 404, 409, 429 | [Actualizar usuario](../features/identity-access/user-management.md#patch-apiv1usersid)                  |
| PATCH  | `/api/v1/users/{id}/status`         | users:manage          | 200, 400, 401, 403, 404, 409, 429 | [Cambiar estado](../features/identity-access/user-management.md#patch-apiv1usersidstatus)                |
| GET    | `/api/v1/audit-entries`             | audit-log:view        | 200, 400, 401, 403, 429           | [Consultar bitácora](../features/identity-access/audit-log.md#get-apiv1audit-entries)                    |

Los `POST` y `PATCH` de `/users` exigen además `X-CSRF-Token`. Las rutas nativas `/api/auth/*` se describen en [sesiones](../features/identity-access/session-authentication.md#rutas-nativas-de-better-auth-apiauth).

Divergencias con `docs/openapi.json`: no declara 429; los errores de better-auth en login y refresh no siguen `ApiError`; las rutas `/api/auth/*` no figuran.
