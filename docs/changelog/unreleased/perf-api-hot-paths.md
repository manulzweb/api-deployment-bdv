# perf/api-hot-paths

- `GET /grading-models`: las versiones de la página se leen en una consulta, no en una por modelo (de 149 a 261 req/s).
- Conteo de beneficiarios por programa: dos consultas en total en lugar de dos por esquema de IES (`GET /programs`, de 220 a 284 req/s).
- Cada petición autenticada lee la sesión y el usuario en paralelo; `TenantPrismaService.forIes` recuerda el esquema de cada IES y no vuelve a consultar `public.ies`.
- Pools de PostgreSQL (app y Better Auth) con máximo (`DB_POOL_MAX`, `AUTH_DB_POOL_MAX`, 10 por defecto), espera de conexión de 5 s y `statement_timeout` de 15 s.
- Producción: logs en JSON, `trust proxy` configurable con `TRUST_PROXY_HOPS` (0 por defecto), `keepAliveTimeout` de 65 s para no dar 502 detrás de un balanceador y sin `/api/auth/reference`.
- `/health` no consume el límite de peticiones.
- Límite general de 100 solicitudes por segundo por ruta e instancia. Las cuentas autenticadas tienen cuotas independientes aunque compartan IP. Las rutas públicas y la bitácora usan la IP que Express resuelve según `TRUST_PROXY_HOPS`. Se conservan las excepciones de recuperación y salud.
