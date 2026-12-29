# Visión general de la arquitectura

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Estructura inspirada en arc42. Vistas: [contexto](system-context.md), [contenedores](containers.md), [componentes](components.md), [dependencias](dependencies.md). Decisiones: [architectural-decisions.md](architectural-decisions.md). Todo sale del código; los objetivos de calidad son inferidos.

## 1. Objetivos

Backend HTTP del programa «Beca de tu Vida»: instituciones (IES), periodos, becarios, seguimiento académico, calificación y promoción, autorreportes, planes de condonación, evidencias, riesgo, alertas y reportes.

| Atributo (inferido)   | Cómo se ve en el código                                              |
| --------------------- | -------------------------------------------------------------------- |
| Aislamiento de datos  | Un esquema PostgreSQL por IES y alcance por usuario                  |
| Seguridad por defecto | Autenticación y autorización globales, deny-by-default, CSRF, Helmet |
| Trazabilidad          | Bitácora, en su mayoría en la misma transacción que el cambio        |
| Mantenibilidad        | Capas fijas, DAO abstractos, validación única con Zod                |
| Operación sencilla    | Un proceso y PostgreSQL; sin broker                                  |

## 2. Restricciones

- Node 22, TypeScript ESM, NestJS 12, Prisma 7, PostgreSQL 16 ([`package.json`](../../app/package.json), [`Dockerfile`](../../app/Dockerfile)).
- Las rutas cuelgan de `/api/v1`; `/health` queda fuera y better-auth usa `/api/auth/*` ([`app.setup.ts`](../../app/src/app.setup.ts#L51)).
- La API no ejecuta DDL: los esquemas de IES los crea otro proceso ([`watch-tenants.ts`](../../app/scripts/watch-tenants.ts)).
- En producción son obligatorios `TRUSTED_ORIGINS`, `BETTER_AUTH_URL` y SMTP; el secreto de better-auth debe tener al menos 32 caracteres.

## 3. Estrategia de solución

Monolito modular. Cada funcionalidad es un módulo de Nest con controller, service, DAO, esquemas Zod y mapper. Lo compartido vive en `common/` (que no importa de `modules/`), `config/` y `database/`. Los módulos se comunican por inyección de servicios exportados, por puertos y por un bus de eventos en memoria; los DAO además leen directamente tablas de otros dominios (ver [dependencies.md](dependencies.md)).

## 4. Vista de ejecución

### Arranque ([`main.ts`](../../app/src/main.ts))

1. Crea la app con `bodyParser: false`; `AuthModule.forRoot()` valida la configuración.
2. En producción usa logs JSON.
3. `configureSecurity` (Helmet, CORS, cookies firmadas, CSRF), `mountBetterAuth` (`/api/auth/*` y después los parsers) y `configureApp` (`trust proxy`, prefijo, versión, pipe Zod, cabecera `Location`).
4. Fuera de producción publica Swagger en `/api/docs`.
5. Activa los hooks de apagado y escucha en `0.0.0.0` con keep-alive de 65 s.

### Petición típica

Middleware → guard de autenticación (JWT y sesión) → autorización (`@RequirePermission`, `@Can.Anyone` o `@Public`) → rate limiting (120 peticiones por minuto por cuenta; 100 por segundo por IP si es anónimo) → interceptores y validación → controller → service (`ScopeService`, reglas, transacción, bitácora) → DAO → mapper. El orden entre guards se deduce del orden de importación en [`app.module.ts`](../../app/src/app.module.ts). Diagrama en [components.md](components.md).

### Trabajo en segundo plano

Las cuatro primeras tareas corren en el proceso `worker` ([`worker.service.ts`](../../app/src/worker/processors/background-worker.service.ts)), con BullMQ sobre `redis-security`; sus frecuencias, prioridades y reintentos están en [`background-jobs.ts`](../../app/src/config/background-jobs.ts). Las tres de eventos corren en la API. Detalle en [el worker](worker.md).

| Tarea                                       | Disparo                        | Persistencia del pendiente                                | Código                                                                                                         |
| ------------------------------------------- | ------------------------------ | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Recalcular riesgo                           | cada 5 s                       | `public.risk_jobs`; 5 intentos                            | [`risk-worker.service.ts`](../../app/src/modules/risk/services/risk-worker.service.ts)                         |
| Generar reportes                            | al pedirlo; revisión cada 60 s | `public.report_exports`; lease 15 min, 3 intentos         | [`report-export-worker.service.ts`](../../app/src/modules/reports/services/report-export-worker.service.ts)    |
| Detectar faltantes y recordar autorreportes | cada 15 min                    | Ninguna: recorre periodos `OPEN` (máx. 100) por IES       | [`alert-sweep.service.ts`](../../app/src/modules/notifications/alert-sweep.service.ts)                         |
| Avisar alertas                              | cada 60 s                      | `alerts.notifiedAt`; se marca antes de enviar, 25 por IES | [`alert-notice.service.ts`](../../app/src/modules/notifications/alert-notice.service.ts)                       |
| Crear fichas al abrir periodo               | evento                         | Ninguna                                                   | [`tracking-events.listener.ts`](../../app/src/modules/academic-tracking/listeners/tracking-events.listener.ts) |
| Preevaluar promociones al cerrar            | evento                         | Ninguna                                                   | [`promotion-events.listener.ts`](../../app/src/modules/promotions/listeners/promotion-events.listener.ts)      |
| Correos de plazos al abrir periodo          | evento                         | Ninguna                                                   | [`period-deadline-notifier.ts`](../../app/src/modules/notifications/period-deadline-notifier.ts)               |

Al apagar, el worker espera los trabajos en curso y la API, los listeners de fichas y promociones; el notificador de plazos no.

Herramienta aparte, sin servidor HTTP: `risk:policy` ([`risk-policy.ts`](../../app/src/risk-policy.ts)) muestra o aplica políticas de riesgo.

## 5. Conceptos transversales

| Concepto        | Resumen                                                                                                                                         | Código                                                                                                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticación   | Sesión de better-auth y JWT EdDSA de 10 min con `sub` y `sid`; sesión y usuario se leen en cada petición                                        | [`jwt-signature.provider.ts`](../../app/src/modules/auth/providers/jwt-signature.provider.ts), [`authenticated-user.service.ts`](../../app/src/modules/auth/services/authenticated-user.service.ts) |
| Autorización    | Permiso por rol en la ruta; alcance por registro en el service (404 fuera de alcance; la configuración de modelos de calificación responde 403) | [`scope.service.ts`](../../app/src/modules/auth/services/scope.service.ts)                                                                                                                          |
| Multi-tenant    | Cliente Prisma por esquema, cacheado, sobre un pool compartido; el nombre del esquema sale de `public.ies` y se valida por expresión regular    | [`tenant-prisma.service.ts`](../../app/src/database/tenant-prisma.service.ts)                                                                                                                       |
| Conexiones      | Pool compartido (`DB_POOL_MAX`, 10) y pool propio de better-auth (`AUTH_DB_POOL_MAX`, 10); espera de conexión 5 s y `statement_timeout` 15 s    | [`database-pool.ts`](../../app/src/database/database-pool.ts)                                                                                                                                       |
| Transacciones   | `TransactionRunner` (public) y `TenantTransactionRunner` (IES); el manejador es opaco (`unknown`)                                               | [`transaction-runner.ts`](../../app/src/common/ports/transaction-runner.ts)                                                                                                                         |
| Errores de base | Unicidad y reglas (`P0001`, `23514`) se traducen a 409 donde el DAO usa los envoltorios                                                         | [`unique-conflict.ts`](../../app/src/database/unique-conflict.ts), [`database-rule-conflict.ts`](../../app/src/database/database-rule-conflict.ts)                                                  |
| Bitácora        | `AuditLogger` dentro de la transacción; `AuditInterceptor` (`@Auditable`, hoy solo al crear usuarios) después de responder el handler           | [`prisma-audit-logger.ts`](../../app/src/database/prisma-audit-logger.ts), [`audit.interceptor.ts`](../../app/src/common/interceptors/audit.interceptor.ts)                                         |
| Archivos        | Disco local, nombres validados, sin seguir enlaces simbólicos, sin sobrescritura                                                                | [`local-file-storage.ts`](../../app/src/modules/storage/local-file-storage.ts)                                                                                                                      |
| Observabilidad  | `Logger` de Nest; `/health` solo indica que el proceso responde                                                                                 | [`health.service.ts`](../../app/src/modules/health/health.service.ts)                                                                                                                               |

## 6. Riesgos y deuda técnica

| Riesgo                                                                | Certeza    | Severidad | Detalle                                                                                                                                                                              |
| --------------------------------------------------------------------- | ---------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Eventos en memoria sin reintento                                      | Confirmado | Media     | Una caída tras abrir o cerrar un periodo pierde la creación de fichas, las preevaluaciones o los correos.                                                                            |
| Bitácora fuera de transacción en `users`                              | Confirmado | Media     | Si falla la escritura, el cambio queda sin registro y solo hay un log.                                                                                                               |
| `/api/auth/*` fuera del pipeline de Nest                              | Potencial  | Media     | Sin guards, throttler, CSRF propio, validación Zod ni interceptor. better-auth aplica sus propios controles, no verificados aquí.                                                    |
| Estado local por instancia                                            | Potencial  | Media     | Archivos en disco, los contadores de subidas en memoria (los de límites están en Redis si se configura), y temporizadores en cada réplica. Escalar horizontalmente exige revisarlos. |
| Trabajo en segundo plano junto a las peticiones                       | Potencial  | Media     | Comparte CPU, memoria y pool; un reporte puede retener una conexión hasta 10 min.                                                                                                    |
| Ciclo de código `ies` → `grading-models` → `academic-periods` → `ies` | Confirmado | Baja      | Se resuelve con `@Global` e inyección opcional.                                                                                                                                      |
| Acoplamiento por datos                                                | Confirmado | Media     | DAO que consultan tablas de otros dominios; un cambio de esquema afecta a varios módulos.                                                                                            |
| Redis opcional en silencio                                            | Confirmado | Media     | Si faltan las URL de Redis, la API arranca sin él y sin avisar; ver estado de Redis.                                                                                                 |
