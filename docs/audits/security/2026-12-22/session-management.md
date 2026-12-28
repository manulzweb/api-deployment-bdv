# Gestión de sesiones

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Revisión estática de solo lectura; los valores por defecto de better-auth no se verificaron en ejecución.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. Diseño observado

| Elemento                  | `main`                                                                                  | `develop`                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Sesión                    | Fila en PostgreSQL (better-auth); cookie de sesión; `cookieCache` desactivado           | Igual, más caché de contexto de autenticación en Redis (usuario/rol/permisos/alcance) con invalidación previa al cambio |
| Verificación por petición | Firma JWT + sesión existente y no vencida + usuario ACTIVE, todo en BD                  | Igual, pero con caché Redis: 30 s ociosos, 5 min máximo                                                                 |
| JWT                       | 10 min, EdDSA, `sid` obligatorio; emitido por `POST /api/v1/auth/refresh` con la cookie | Igual                                                                                                                   |
| Logout                    | `signOut` revoca de inmediato (probado)                                                 | Igual                                                                                                                   |
| Desactivar usuario        | Borra todas sus sesiones en la misma transacción                                        | Igual, más anuncio `changing()` a la caché                                                                              |
| Reset de contraseña       | No revoca sesiones                                                                      | Revoca (`revokeSessionsOnPasswordReset: true`)                                                                          |
| Parámetros de sesión      | Implícitos (defaults de la librería)                                                    | Sin cambios reportados                                                                                                  |

## 2. Estado por tema

| ID               | Tema                                                                                                                                                          | Sev. | `main`                                                                                                                               | `develop`                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| ID-007           | Sesión de 7 días deslizantes por defecto (no verificado en runtime), sin tiempo absoluto/inactividad ni límite de sesiones; `rememberMe` lo decide el cliente | P3   | **Potencial**                                                                                                                        | No verificado                                                                  |
| ID-002           | Reset/cambio de contraseña no revoca sesiones                                                                                                                 | P2   | **Confirmado** (config) / Potencial (efecto)                                                                                         | **Mitigado** para reset; `change-password` Potencial (depende del cliente)     |
| ID-013 / API-016 | CSRF omitido en login, refresh, logout y `/api/auth/*`; depende de `SameSite`, preflight y comprobación de `Origin`                                           | P4   | **Mitigado** (defensa por Bearer, JSON y CORS explícito; `urlencoded` activo permite peticiones simples a rutas públicas: Potencial) | Mitigado; develop exige JSON (415) en login                                    |
| ID-016           | `signInEmail` puede devolver el token de sesión en el cuerpo; IP de sesión desde `X-Forwarded-For`                                                            | P4   | No verificado                                                                                                                        | IP: **Mitigado** (API-004); token en cuerpo: No verificado                     |
| API-013          | Respuestas autenticadas sin `Cache-Control: no-store` (solo el endpoint CSRF lo fija)                                                                         | P4   | **Confirmado**                                                                                                                       | No verificado                                                                  |
| DX-009           | Revocación con caché: si `changing()` falla, solo la instancia local marca `stale`; otras réplicas sirven entradas hasta 5 min                                | P3   | No aplicable                                                                                                                         | **Confirmado** en código                                                       |
| DV-020           | Cambios que no pasan por `changing()` (estado de la IES, del beneficiario, cambios directos en BD) quedan hasta 5 min                                         | P4   | No aplicable                                                                                                                         | **Potencial**                                                                  |
| DX-010 / DP-012  | Redis como frontera de confianza: contexto de autenticación sin firmar                                                                                        | P3   | No aplicable                                                                                                                         | **Confirmado** / Potencial según exposición de Redis (ver `redis-security.md`) |
| ID-009           | Operadores y estudiantes de una IES inactiva siguen autenticados                                                                                              | P3   | Potencial                                                                                                                            | Persistente                                                                    |
| (PV-003)         | Sesiones (`ipAddress`, `userAgent`) y tokens `verification` sin política de retención                                                                         | P3   | Confirmado                                                                                                                           | Confirmado (DP-010)                                                            |

## 3. Requisitos para el cliente (frontend, No aplicable en el repositorio)

El repositorio no incluye frontend. Para que el diseño sea seguro, el cliente debe:

- Guardar el JWT solo en memoria y renovarlo con `POST /auth/refresh` (cookie HttpOnly); no persistirlo en `localStorage`.
- Enviar `Authorization: Bearer` y `X-CSRF-Token` en toda escritura; obtener el token de `GET /api/v1/csrf-token`.
- Mantener frontend y API en el mismo "site" si la cookie queda con `SameSite=Lax`.
- Tratar un 401 como cierre de sesión y limpiar el estado local.

Detalle en `frontend-security.md`.

## 4. Recomendaciones

1. Fijar explícitamente `session.expiresIn`, `updateAge`, `advanced.useSecureCookies` y `defaultCookieAttributes`; considerar un tope absoluto y de inactividad (más corto para ADMIN/SUPERVISOR).
2. En develop, anunciar también después del commit y usar un `epoch` persistido cuando falle Redis (DX-009); incluir cambios de IES y de estado de beneficiario.
3. Forzar `revokeOtherSessions` en el cambio de contraseña (ruta Nest propia).
4. Middleware global `Cache-Control: no-store` bajo `/api`.

## 5. No verificado

Atributos reales de la cookie en producción (`Secure`, `SameSite`, `Domain`), TTL efectivo de sesión y comportamiento de `refresh` con sesión próxima a expirar. Requieren una ejecución autorizada (ver `security-testing.md`).

Diagrama: `diagrams/session-lifecycle.md`.
