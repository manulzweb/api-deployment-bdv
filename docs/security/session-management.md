# Gestión de sesiones, tokens, cookies, CSRF y CORS

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Diagrama: [ciclo de sesión](../architecture/diagrams/tecnico/seguridad.md#sesión-inicio-renovación-y-cierre).

## Sesión y token

| Elemento             | Valor                                                                                                              | Origen                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Sesión               | fila en `session`; 7 días (`Max-Age=604800` observado), valor por defecto de better-auth con renovación deslizante | [`better-auth.config.ts`](../../app/src/modules/auth/config/better-auth.config.ts#L69) |
| Caché de sesión      | desactivada: el logout surte efecto inmediato                                                                      | `cookieCache.enabled: false`                                                           |
| Access token         | JWT EdDSA, 10 minutos, `sub` y `sid`; va en `Authorization: Bearer`                                                | plugin `jwt`                                                                           |
| Refresh              | `POST /api/v1/auth/refresh` con la cookie de sesión                                                                | [`auth.controller.ts`](../../app/src/modules/auth/controllers/auth.controller.ts)      |
| Sesiones simultáneas | sin límite                                                                                                         | -                                                                                      |

| Evento                            | Revoca sesiones                           |
| --------------------------------- | ----------------------------------------- |
| Logout                            | la actual                                 |
| Desactivar usuario                | todas, en la misma transacción            |
| Cambio de correo de un estudiante | todas, y los tokens de enlace             |
| Cambio de rol o de IES            | no, pero el rol se relee en cada petición |
| Restablecer contraseña            | **no** (F-IAM-003)                        |

El cuerpo del login incluye el token de sesión, además de la cookie (F-IAM-011): un cliente que lo guarde en almacenamiento accesible a JavaScript anula la protección `HttpOnly`.

## Cookies

| Cookie                                                            | Atributos                                                              | Notas                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------- |
| `better-auth.session_token` (`__Secure-` si la URL base es https) | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` según `BETTER_AUTH_URL` | firmada                               |
| `csrf_client` / `__Host-csrf_client`                              | `HttpOnly`, `Lax`, firmada, `Secure` en producción                     | identificador aleatorio por navegador |
| `csrf_token` / `__Host-csrf_token`                                | igual                                                                  | doble envío                           |

## CSRF

[`csrf.ts`](../../app/src/config/csrf.ts): doble envío con `csrf-csrf`; el token (`GET /api/v1/csrf-token`) es un HMAC ligado al identificador de la cookie, no a la sesión de usuario. Se exige en la cabecera `X-CSRF-Token` para todo método de escritura.

Exentas: `POST /api/v1/auth/{login,refresh,logout,forgot-password,reset-password}`, `GET /api/v1/auth/me`, `/health` y `/api/auth/*`. En `/api/auth/*` better-auth comprueba el origen cuando hay cookie (reproducido: 403 con origen ajeno). En las rutas de Nest que llaman a `auth.api` no se comprueba el origen, y el parser `urlencoded` acepta formularios: queda la posibilidad de CSRF de inicio de sesión (F-IAM-012, potencial). `SameSite=Lax` impide que un POST de otro sitio envíe la cookie para refresh o logout.

## CORS y cabeceras

[`app.setup.ts`](../../app/src/app.setup.ts#L140): con credenciales, solo `TRUSTED_ORIGINS`; `*` impide el arranque. Fuera de producción se admite además cualquier puerto de `localhost` y `127.0.0.1` y peticiones sin `Origin`. Expone `Content-Disposition`, `Location` y `X-Incomplete-Ies`; admite `X-API-Key`, que nadie usa (F-PLT-027). Helmet con CSP siempre; HSTS de un año solo en producción. Las descargas de evidencias añaden `no-store`, `nosniff` y CSP `sandbox`; las de informes `no-store`; las de autorreportes no (F-STS-006).

## Caché, colas y Redis

Redis figura en Compose pero el código no lo usa (F-SEC-08). No hay caché de datos de usuario. Las colas de riesgo e informes son tablas PostgreSQL; los eventos entre módulos van en memoria del proceso; límites y semáforos son por instancia (F-PLT-004).
