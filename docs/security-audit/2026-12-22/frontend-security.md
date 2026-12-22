# Seguridad del frontend y contrato con el cliente

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. Estado

**No aplicable al repositorio.** Este repositorio contiene solo el backend (NestJS). No hay código de cliente, de modo que no se auditó XSS en el DOM, almacenamiento en el navegador, CSP del cliente ni dependencias del frontend. Este documento fija lo que el backend **espera** del cliente y lo que el equipo del frontend debe verificar.

## 2. Contrato de seguridad que el cliente debe cumplir

| Tema                         | Lo que hace el backend                                                                                               | Obligación del cliente                                                                                                                                  | Estado                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Sesión                       | Cookie de sesión de better-auth (HttpOnly)                                                                           | Enviar las peticiones con credenciales hacia el origen de la API; no leer la cookie desde JS                                                            | Backend Confirmado; cliente No verificado                                          |
| JWT                          | 10 min, EdDSA; se obtiene con `POST /api/v1/auth/refresh`                                                            | Conservarlo en memoria; renovarlo antes de expirar; no usar `localStorage`/`sessionStorage`                                                             | No verificado                                                                      |
| Autorización de rutas        | `Authorization: Bearer <JWT>`                                                                                        | Enviarlo en toda ruta protegida; ocultar controles según `GET /auth/me` es solo comodidad, no control                                                   | No verificado                                                                      |
| CSRF                         | Doble envío firmado: cookie de cliente (`__Host-` en producción) + cabecera `X-CSRF-Token` en toda escritura de Nest | Obtener el token de `GET /api/v1/csrf-token` (respuesta `no-store`), reenviarlo en POST/PATCH/PUT/DELETE y reintentar una vez ante 403 por token        | No verificado; el endpoint y la cabecera no están en `docs/openapi.json` (API-015) |
| Rutas exentas de CSRF        | `auth/login`, `refresh`, `logout`, `me`, `forgot-password`, `reset-password` y `/api/auth/*`                         | Enviar siempre `Content-Type: application/json` (develop devuelve 415 si no)                                                                            | Mitigado (ID-013)                                                                  |
| Mismo "site"                 | Cookie con `SameSite=Lax` por defecto (no fijado en el repositorio)                                                  | Servir el frontend y la API en el mismo sitio (subdominios) o acordar `SameSite=None; Secure` explícito                                                 | No verificado (depende del despliegue)                                             |
| CORS                         | Lista exacta de orígenes con credenciales en producción; sin comodín                                                 | Declarar el origen en `TRUSTED_ORIGINS`; no depender de `localhost` en producción                                                                       | Backend Mitigado                                                                   |
| Enlaces de correo            | Reset e invitación apuntan a `FRONTEND_URL/reset-password?token=`                                                    | La ruta del cliente debe leer el token, enviarlo por POST y limpiar la URL (`history.replaceState`); no enviar el token a terceros (Referer, analítica) | No verificado                                                                      |
| Cabeceras de caché           | Solo `/csrf-token` fija `no-store` (API-013)                                                                         | No cachear respuestas autenticadas en el cliente compartido                                                                                             | Backend Confirmado (brecha)                                                        |
| Campos de URL                | `website` de IES acepta cualquier esquema (API-008, Potencial)                                                       | Renderizar `href` solo si el esquema es `http(s)`; nunca `javascript:`                                                                                  | No verificado                                                                      |
| Texto libre                  | Se almacena tal cual (notas, observaciones, motivos)                                                                 | Escapar al renderizar; no usar `innerHTML`                                                                                                              | No verificado                                                                      |
| Descarga de archivos         | `attachment`, `nosniff`, CSP `sandbox` (develop)                                                                     | Descargar como blob con nombre local; no incrustar el archivo en la página                                                                              | No verificado                                                                      |
| Datos de bienestar y menores | El backend limita por rol (develop)                                                                                  | No mostrar ni cachear datos de bienestar a roles sin permiso; no volcarlos a consola/analítica                                                          | No verificado                                                                      |
| Cierre de sesión             | `signOut` revoca en servidor                                                                                         | Llamar `POST /auth/logout` y borrar el JWT en memoria; tratar 401 como fin de sesión                                                                    | No verificado                                                                      |

## 3. Lista de verificación para el equipo del frontend (pendiente de ejecutar)

1. Ningún token ni dato personal en `localStorage`, `sessionStorage`, IndexedDB ni URL.
2. CSP del frontend sin `unsafe-inline`/`unsafe-eval`; Subresource Integrity para scripts de terceros.
3. Auditoría de dependencias del frontend (`npm audit`, SBOM) igual que el backend (ver `supply-chain-security.md`).
4. Pruebas E2E del flujo CSRF (obtención, expiración, reintento) y de expiración del JWT.
5. Sin datos reales en capturas, tickets ni entornos de demostración (el repositorio de seeds usa `example.com`).

## 4. Qué debe hacer el backend para facilitar el cumplimiento

- Documentar `/csrf-token`, `X-CSRF-Token`, 429 y `cookieAuth` en OpenAPI (API-015).
- Fijar atributos de cookie y `Cache-Control: no-store` explícitamente.
- Restringir `website` a `http(s)` y limitar longitudes (API-008, API-014).
