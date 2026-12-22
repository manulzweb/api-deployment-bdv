# Arquitectura de seguridad

> **CONFIDENCIAL: USO INTERNO DEL EQUIPO AUTORIZADO.** Describe la arquitectura real y sus controles, incluidas debilidades sin corregir. **No publicar en repositorio público.** No contiene secretos ni datos personales.

Fecha: 2026-12-21. Fuente: lectura del código de `main` @ `4c8631c` y `develop` @ `f967dee`. Los diagramas están en [diagrams/trust-boundaries.md](diagrams/trust-boundaries.md) y [diagrams/data-flow.md](diagrams/data-flow.md). Lo que no se pudo verificar (producción, librerías no leídas) se indica como No verificado.

## 1. Resumen del sistema

API REST de backend para el programa de becas "Beca de tu Vida": gestiona instituciones de educación superior (IES), programas, periodos académicos, beneficiarios (estudiantes becarios), modelos de calificación y auditoría. Roles: `ADMIN` (Secretaría), `SUPERVISOR` (Secretaría, supervisión), `IES_OPERATOR` (personal de una IES) y `STUDENT` (becario). No hay frontend en el repositorio.

| Componente    | Tecnología y versión (según `package-lock.json`)                                                                                                           |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime       | Node.js 22 (imagen `node:22-alpine`), TypeScript 6.0.3                                                                                                     |
| Framework     | NestJS 12.6.3 sobre Express 5.3.0                                                                                                                          |
| Autenticación | better-auth 1.7.30 (correo y contraseña, sin registro público, plugin `jwt` EdDSA/Ed25519); `@nestjs/authentication` 1.0.0 y `@nestjs/authorization` 1.0.0 |
| Validación    | zod 4.6.7 (`strictObject` en esquemas de entrada)                                                                                                          |
| CSRF          | csrf-csrf 4.1.0 (doble envío firmado); cookies `__Host-` en producción                                                                                     |
| Cabeceras     | helmet 9.0.0 (CSP siempre; HSTS solo en producción)                                                                                                        |
| Rate limit    | `@nestjs/throttler` 6.8.0                                                                                                                                  |
| ORM y BD      | Prisma 7.10.1 con `@prisma/adapter-pg` y `pg` 8.23.1; PostgreSQL 16                                                                                        |
| Archivos      | multer 2.5.0 (memoria), fflate (0.8.2 en `main`, 0.8.4 en `develop`)                                                                                       |
| Correo        | nodemailer 10.6.6 (SMTP; en no producción `jsonTransport`)                                                                                                 |
| Redis         | Solo en `develop`: cliente `redis` 5.12.5, dos instancias (`redis-cache` y `redis-security`)                                                               |

El orden de las capas de acceso de cada petición protegida (según `identity.md`) es: Helmet, CORS, cookie-parser, CSRF, parsers de cuerpo, guard de autenticación (capas 1 y 2: firma EdDSA, `iss`, `aud`, `exp`, `sub`, `sid`; capa 3: sesión vigente en BD; capa 4: usuario activo con rol válido), `ThrottlerGuard` global, guard de autorización (capa 5: permiso por rol; capa 6: alcance por IES o estudiante), interceptores, pipe de validación Zod. Ruta sin decorador `@RequirePermission`, `@Can` o `@Public` responde 403 (deny-by-default, probado). El orden exacto de guards se infirió del código y de los tests, no se verificó en ejecución.

## 2. Componentes y responsabilidades de seguridad

### 2.1 Pipeline Nest (`/api/v1/*`)

- Prefijo global `api` y versionado por URI `v1`; excepciones: `/health` y, en `develop`, `/health/ready` (sin prefijo ni versión).
- Todos los cuerpos, parámetros y consultas se declaran con esquema Zod; `StandardSchemaValidationPipe` global. `loginSchema` es `z.object` (descarta campos extra, no los rechaza).
- Errores sin pila ni detalle de BD hacia el cliente; no existe un exception filter global (LG-008).
- Límite de cuerpo JSON de 100 kb; `keepAliveTimeout` 65 s y `headersTimeout` 66 s; sin `requestTimeout` propio (DX-005).

### 2.2 Better Auth montado como Express crudo (`/api/auth/*`)

`server.all('/api/auth/*splat', toNodeHandler(auth))` se monta antes del enrutador de Nest (`mount-better-auth.ts`). Esas rutas **no pasan** por el throttler global, el pipe Zod, el interceptor de auditoría ni el CSRF de Nest (API-002, ID-005). Ver [attack-surface.md](attack-surface.md).

- `main`: sin `rateLimit`, `advanced.ipAddress` ni `disabledPaths` configurados; defaults de la librería no verificados (ID-001, API-004, ID-016).
- `develop`: `rateLimit.customRules['/sign-in/email']: false` (lo sustituye `LoginThrottle`), `advanced.ipAddress.ipAddressHeaders: [CLIENT_IP_HEADER]` (cabecera interna que fija la API desde `req.ip`), `disabledPaths: ['/update-user']`, `revokeSessionsOnPasswordReset: true`, hooks `before`/`after` de login y de revocación de sesiones.

### 2.3 Identidad, sesión y tokens

- Sesión de better-auth en PostgreSQL (`public.session`), cookie `HttpOnly`; `cookieCache` deshabilitado: cada petición revalida sesión y usuario en BD, y el logout revoca de inmediato.
- `POST /api/v1/auth/refresh` emite un JWT EdDSA (Ed25519) de 10 minutos con `sub` y `sid`; el JWT **no lleva rol**: rol, estado, IES y `studentId` se leen de BD en cada petición.
- El hook `session.create.before` rechaza cuentas no `ACTIVE` (fail-closed); desactivar una cuenta borra sus sesiones en la misma transacción.
- Campos `role`, `status`, `iesId`, `studentId` con `input: false`: sin mass assignment por rutas nativas (probado: `/api/auth/update-user` responde 400).
- Sin MFA ni SSO (ID-004). Sesiones de 7 días deslizantes por defecto de la librería, sin timeout absoluto ni límite de sesiones (ID-007).
- Recuperación: `forgot-password` con respuesta uniforme, token de 15 minutos de un solo uso; invitación de 48 horas creada por el administrador; el enlace se construye con `FRONTEND_URL`, no con el `Origin`.
- `develop` añade una caché Redis del contexto de autenticación con invalidación previa al cambio (DX-009, DX-010).

### 2.4 Multi-tenant por esquema en PostgreSQL

- Un único cluster y una única base de datos. El esquema `public` contiene identidad (`user`, `session`, `account`, `verification`, `jwks`), `ies`, `audit_logs`, `beneficiary_index` (índice global de documentos), y vistas consolidadas `public.v_*` (`UNION ALL` de todos los esquemas).
- Cada IES tiene un esquema `ies_<sufijo>` con sus tablas (beneficiarios, fichas de seguimiento, notas, etc.). El nombre del esquema lo genera el servidor, se valida con regex y `CHECK` en tres capas (`^ies_[a-z0-9_]{2,40}$`) y se lee de `public.ies`, nunca de la petición. La única interpolación de identificador (`Prisma.raw`) usa un nombre validado; el resto del SQL crudo está parametrizado.
- `TenantPrismaService` crea un cliente por esquema que comparte `pg.Pool` con el cliente público (máximo 10 conexiones, `statement_timeout` 15 s, espera de 5 s).
- Triggers: `audit_logs` de solo inserción; versiones de modelo de calificación publicadas inmutables; notas enviadas y fichas cerradas bloqueadas; periodo cerrado por IES (`bdv_assert_period_not_closed`); sincronización de `beneficiary_index`.
- No hay RLS ni rol por tenant (DB-002). La aplicación usa un único rol de BD: en `main`/Compose, el superusuario del cluster (DB-001, DO-006). En `develop` el compose crea el rol `bdv_app` (sin superusuario, sin DDL) con permisos DML sobre todas las tablas, incluidas las de auditoría (DX-016).

### 2.5 Auditoría

- Servicios de dominio: auditoría en la misma transacción que el cambio (`AuditLogger.record(entry, tx)`), fail-closed, probada.
- `/users`: `@Auditable` mediante interceptor, **después** del commit y fail-open (ID-014, DB-004, LG-001; persiste en `develop`).
- Las filas de servicios no guardan IP de origen (DB-005, LG-003, DV-012); no hay `request_id` (LG-004). Sin auditoría de lecturas ni, en `main`, de eventos de autenticación (ID-006, LG-002).
- `audit_logs` guarda PII en operaciones de edición (DB-006, LG-005); en `develop` también texto libre de bienestar y seguimiento (DP-003).

### 2.6 Importación y archivos

- `main`: importador XLSX endurecido (firma ZIP, 2 MiB, 8 MiB descomprimidos medidos en vivo, 256 entradas, rutas de hoja en lista blanca, rechazo de macros, enlaces externos y DOCTYPE, fórmulas nunca evaluadas, 1000 filas, 100 000 celdas). Multer en memoria, `files: 1`, `fields: 0`. Hasta 1000 correos de invitación por petición (API-012, BL-010).
- `develop`: además `evidences` y `storage`: archivos PDF, PNG, JPG, DOC y DOCX hasta 10 MiB, guardados en el volumen local `evidence_data` con nombre `uuid.ext`, modo `0600`/`0700`, `wx` y `O_NOFOLLOW`; SHA-256 verificado al servir; descarga con `Content-Disposition: attachment`, `nosniff`, `no-store` y CSP `sandbox`; auditoría `EVIDENCE_DOWNLOAD` fail-closed. Sin antimalware, sin cuota, sin retención (DX-002, DX-003, DX-004, DX-014).
- Exportes de reportes en `develop`: XLSX con celdas `inlineStr` y prefijo `'` ante `= + - @ \t \r`; el archivo se guarda como `bytea` en `public.report_exports` durante 24 horas (DX-015, DV-008, DV-009, DP-006, DP-007).

### 2.7 Correo

SMTP vía nodemailer (TLS mínimo 1.2 según DO). En no producción se usa `jsonTransport` y los correos se descartan en silencio (API-007). Contenido con `escapeHtml` y `encodeURI`; los enlaces de recuperación e invitación llevan el token en la query string (PV-007); los enlaces de reporte van a `FRONTEND_URL`. `develop` añade avisos de reporte listo y de alertas de riesgo con el nombre del estudiante (DP-009).

### 2.8 Redis (solo `develop`)

| Instancia        | Uso                                                                           | Política                                     |
| ---------------- | ----------------------------------------------------------------------------- | -------------------------------------------- |
| `redis-cache`    | Caché de lectura (dashboard y otros)                                          | `allkeys-lfu`                                |
| `redis-security` | Límite de login, contadores del throttler, caché de contexto de autenticación | `noeviction`, `maxmemory` 128 MB por defecto |

Ambas con contraseña y ACL `+@all -@dangerous` sobre `~bdv:*`, sin puerto publicado al host, versión fijada por tag (sin digest), timeouts de 2 s de conexión y 200 ms por comando, sin cola de comandos y circuito abierto de 5 s. Políticas de fallo: login pasa a PostgreSQL (`login_attempts`); el límite general pasa a memoria por proceso (fail-open); si fallan ambos, el login se deniega. Riesgos: DX-001, DX-007 a DX-013. En `main` no hay cliente Redis, aunque `docker-compose.yml` levanta el servicio (DO-007, API-006).

### 2.9 CI/CD y cadena de suministro

Seis workflows de GitHub Actions: CodeQL, validación de commits/ramas, Quality Gate (lint, oxlint, tipos, knip, cspell, pruebas, build, diff de OpenAPI), release, seguridad (Gitleaks, Trivy fs e imagen) y SonarQube (solo push a `develop`, quality gate comentado). `permissions: contents: read` por defecto, sin `pull_request_target`, sin interpolación directa de `${{ github.event.* }}` en scripts. **Ninguno corre hoy** por fallo de facturación de la organización (DO-001); los merges siguen entrando a `main` con checks en rojo (DO-002). Acciones por tag mutable (DO-004), sin Dependabot (DO-003), sin SBOM ni firma (DO-012). Lockfile v3 con integridad y registros solo de npmjs.

### 2.10 Despliegue

El repositorio solo contiene `docker-compose.yml` de desarrollo (target `dev`, `NODE_ENV` por defecto `development`, ejecuta migraciones y seed, `start:dev`). El `Dockerfile` tiene etapa `runtime` multi-etapa con `USER node`, `NODE_ENV=production` y sin gestor de paquetes. El despliegue real (Dokploy y Traefik, según los agentes) **No verificado**.

## 3. Controles existentes por categoría

Estado en `main` y `develop`. "Mitigado" = el hallazgo de `main` queda resuelto o reducido en `develop`.

| Categoría            | Control                                                                                           | `main`                                                                                    | `develop`                                                                                                     | Referencias                                                |
| -------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Autenticación        | Sin registro público; cuentas por ADMIN                                                           | Sí                                                                                        | Sí                                                                                                            | Control C1 de `identity.md` (`disableSignUp: true`)        |
| Autenticación        | Hash de contraseñas por better-auth (scrypt por defecto, no verificado en runtime)                | Sí                                                                                        | Sí                                                                                                            | ID-016                                                     |
| Autenticación        | Límite de fuerza bruta de login                                                                   | **No** (solo 100 req/s globales)                                                          | Sí: 3 fallos por correo, 30 fallos por IP con retardo, 300 req por IP, HMAC en claves, respaldo en PostgreSQL | ID-001, API-001, LG-011, DX-001, DX-013                    |
| Autenticación        | MFA                                                                                               | No                                                                                        | No                                                                                                            | ID-004                                                     |
| Sesión               | Sesión verificada en BD en cada petición; revocación inmediata                                    | Sí                                                                                        | Sí, con caché Redis y ventanas (hasta 5 min en caso degradado)                                                | DX-009                                                     |
| Sesión               | Revocación de sesiones al reset de contraseña                                                     | No                                                                                        | Sí (`revokeSessionsOnPasswordReset: true`)                                                                    | ID-002                                                     |
| Tokens               | JWT EdDSA, 10 min, sin rol, `iss`/`aud` obligatorios                                              | Sí                                                                                        | Sí                                                                                                            | pruebas `alg:none`, HS256, clave ajena                     |
| Autorización         | Deny-by-default y RBAC por permisos                                                               | Sí                                                                                        | Sí                                                                                                            | [roles-permissions-matrix.md](roles-permissions-matrix.md) |
| Autorización         | Alcance por IES y estudiante con 404 fuera de alcance                                             | Sí                                                                                        | Sí (y `canAccessStudent` exige también la IES del estudiante)                                                 | `operator-isolation.e2e-spec.ts`                           |
| Entrada              | Zod estricto en todos los cuerpos de módulos                                                      | Sí                                                                                        | Sí                                                                                                            | API, DV                                                    |
| Entrada              | SQL parametrizado; identificadores validados                                                      | Sí                                                                                        | Sí                                                                                                            | API, DB                                                    |
| CSRF                 | Doble envío firmado en rutas Nest que escriben; omitido en login, refresh, logout y `/api/auth/*` | Sí                                                                                        | Sí                                                                                                            | ID-013, API-016                                            |
| Cabeceras            | Helmet, CSP, HSTS (solo producción), CORS con lista explícita en producción sin comodín           | Sí                                                                                        | Sí                                                                                                            | API                                                        |
| Entorno              | Validación de entorno al arrancar                                                                 | Parcial (secretos ≥ 32, `TRUSTED_ORIGINS` y `BETTER_AUTH_URL` obligatorios en producción) | Parcial (`env.schema.ts`: enum, rechazo de valores públicos y de `FRONTEND_URL`; `NODE_ENV` sigue opcional)   | DO-005, DX-008                                             |
| IP del cliente       | Express con `trust proxy` por saltos                                                              | `TRUST_PROXY_HOPS` por defecto 0                                                          | Igual; Better Auth lee la IP desde cabecera interna                                                           | API-005, DO-008, DX-001                                    |
| Datos                | Auditoría en la misma transacción en servicios de dominio                                         | Sí                                                                                        | Sí                                                                                                            | DB-004 (excepción `/users`)                                |
| Datos                | `audit_logs` inmutable por trigger                                                                | Sí; eludible por el dueño de la tabla                                                     | Igual; `bdv_app` con DML completo                                                                             | DB-003, DX-016                                             |
| Datos                | Rol de BD sin superusuario                                                                        | No                                                                                        | Sí en compose de desarrollo; producción No verificado                                                         | DO-006, DX-016                                             |
| Datos                | TLS hacia PostgreSQL                                                                              | No                                                                                        | No                                                                                                            | DB-009                                                     |
| Archivos             | Importador XLSX endurecido                                                                        | Sí                                                                                        | Sí                                                                                                            | API                                                        |
| Archivos             | Control de rutas de almacenamiento                                                                | N/A                                                                                       | Sí                                                                                                            | DX-014                                                     |
| Archivos             | Antimalware o CDR                                                                                 | N/A                                                                                       | **No** (ClamAV retirado en el commit `83cf1be`)                                                               | DX-003                                                     |
| Logging              | Redacción de correo, URL y token en errores; logs sin destinatario                                | Sí                                                                                        | Sí                                                                                                            | LG, PV-007                                                 |
| Privacidad           | Mappers de respuesta con lista blanca                                                             | Sí                                                                                        | Sí                                                                                                            | PV-004                                                     |
| Privacidad           | Registro de autorización y finalidad; retención y supresión                                       | No                                                                                        | No                                                                                                            | PV-002, PV-003, DP-002, DP-010                             |
| Cadena de suministro | Lockfile v3 con integridad; `npm ci`; contenedor `runtime` sin npm                                | Sí                                                                                        | Sí                                                                                                            | DO-016                                                     |
| Cadena de suministro | Escaneo automático en CI                                                                          | Configurado, inoperante                                                                   | Igual                                                                                                         | DO-001                                                     |
| Disponibilidad       | Throttle global; límites específicos de recuperación 3/min y 5/min                                | Sí                                                                                        | Sí; en `develop` 120 req/min por usuario autenticado, 100 req/s por IP anónima                                | `config/throttle.ts`                                       |

## 4. Debilidades arquitectónicas transversales

1. **Dos superficies de autenticación**: las rutas Nest endurecidas y las nativas de Better Auth (API-002, ID-005, DX-007).
2. **Aislamiento entre IES solo en la aplicación**, con un único rol y un pool compartido (DB-002, DB-019).
3. **Cuenta de BD privilegiada** y bitácora cuya inmutabilidad depende de ese rol (DB-001, DB-003, DO-006, LG-006, DX-016).
4. **Auditoría incompleta**: fail-open en usuarios, sin IP, sin `request_id`, sin lecturas sensibles, con PII (ID-014, DB-004, DB-005, DB-006, LG-001 a LG-005, DP-001, DP-003).
5. **Dependencia del entorno**: comportamiento de seguridad condicionado por `NODE_ENV`, `TRUST_PROXY_HOPS` y variables opcionales (API-005, API-007, DO-005, DO-008, DX-001, DX-008).
6. **Pipeline de entrega sin controles activos** (DO-001 a DO-004).
7. **Datos sensibles sin cifrado en reposo, sin autorización de tratamiento y sin retención** en `develop` (DP-002, DP-006, DP-010).
8. **Confianza en Redis como frontera** (contexto de autenticación sin firma, `v8.deserialize`, una sola credencial) (DX-010).
