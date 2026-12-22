# Convenciones de la API

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

Contrato generado: [`openapi.json`](../openapi.json). Errores: [errors.md](errors.md).

## Rutas y versión

- Prefijo `/api` y versión por URI, `v1` por defecto: `/api/v1/...` ([`app.setup.ts`](../../app/src/app.setup.ts#L47)).
- Fuera del prefijo: `GET /health` y las rutas de better-auth `/api/auth/*`.
- `GET /api/v1/csrf-token` lo sirve un middleware y **no aparece en OpenAPI**.
- Swagger en `/api/docs` fuera de producción.

## Autenticación y autorización

- `Authorization: Bearer <jwt>` (EdDSA, 10 minutos). El flujo es `POST /api/v1/auth/login` (cookie de sesión) y `POST /api/v1/auth/refresh` (JWT).
- Cada petición comprueba sesión y usuario `ACTIVE` en la base; el rol no viaja en el token.
- Denegación por defecto; permisos por rol en [`enums/index.ts`](../../app/src/common/enums/index.ts#L49).
- Alcance: `ADMIN` y `SUPERVISOR` global, `IES_OPERATOR` su IES, `STUDENT` sí mismo; fuera de alcance, `404`.

## CSRF

Token de doble envío ([`csrf.ts`](../../app/src/config/csrf.ts)). Las escrituras (`POST`, `PATCH`, `PUT`, `DELETE`), **también con JWT**, necesitan:

1. `GET /api/v1/csrf-token` con cookies; responde `{"csrfToken":"..."}` y `Cache-Control: no-store`.
2. Enviar `X-CSRF-Token` y las cookies `csrf_client` y `csrf_token` (`__Host-` en producción).

Exentas: `/health`, `/api/auth/*` y `auth/login`, `refresh`, `logout`, `forgot-password`, `reset-password` (y `GET auth/me`). `GET`, `HEAD` y `OPTIONS` no requieren token.

## CORS y cabeceras

Con credenciales; métodos `GET HEAD POST PUT PATCH DELETE OPTIONS`; cabeceras admitidas `Content-Type`, `Authorization`, `X-CSRF-Token`, `X-API-Key` (no existe autenticación por API key); expuestas `Content-Disposition` y `Location`; preflight de 600 s. Helmet siempre activo.

## Entrada y salida

- JSON. La validación global usa los esquemas Zod de cada parámetro; los esquemas estrictos rechazan campos desconocidos.
- Identificadores: texto de 1 a 100 caracteres sin espacios en los extremos. Motivos: 1 a 500. Búsqueda: 1 a 150.
- Fechas ISO 8601; sin hora se interpretan al inicio o al final del día en Colombia.
- Listas paginadas: `page` (1 por defecto) y `limit` (20, máximo 100); respuesta `{ "data": [], "meta": { "page", "limit", "total", "totalPages", "hasNext", "hasPrev" } }`.
- Una creación `201` cuyo cuerpo tiene `id` incluye `Location`.

```http
GET /api/v1/ies?page=2&limit=10
Authorization: Bearer <jwt>
```

## Límites

100 peticiones por segundo por cuenta (o por IP sin sesión); más estrictos en recuperación de contraseña (3 y 5 por minuto) y evidencias (60 por minuto). Las subidas tienen además límite de concurrencia (`429` con `Retry-After`). Las rutas `/api/auth/*` no pasan por los guards de NestJS.
