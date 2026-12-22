# Alcance de la auditoría

> **CONFIDENCIAL: USO INTERNO DEL EQUIPO AUTORIZADO.** Este documento forma parte de una auditoría de seguridad autorizada y describe debilidades sin corregir. **No publicar en repositorio público** ni compartir fuera de las personas autorizadas. No contiene secretos ni datos personales.

- Fecha del informe: 2026-12-21
- Tipo: revisión estática de solo lectura (código, configuración, historial git, CI/CD, dependencias). No se ejecutó la aplicación, no se conectó a ninguna base de datos real y no se hicieron peticiones HTTP.
- Estado de los hallazgos: se usan los estados definidos en [methodology.md](methodology.md) (Confirmado, Potencial, Mitigado, No verificado, No aplicable). Los identificadores (`ID-`, `API-`, `DB-`, `BL-`, `DO-`, `LG-`, `PV-`, `QA-`, `DV-`, `DX-`, `DP-`) son los originales de cada agente; el mapeo a `F-xxx` lo publica el consolidador.
- Este documento no declara cobertura total ni certificación de ningún tipo.

## 1. Objetos auditados

| Objeto                | Referencia                   | Fecha del commit | Cómo se accedió                                                                                                                                                          |
| --------------------- | ---------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rama `main`           | `4c8631c` (merge del PR #71) | 2026-12-17       | Checkout del repositorio local, solo lectura                                                                                                                             |
| Rama `origin/develop` | `f967dee`                    | 2026-12-21       | Referencia remota en el mismo repositorio (`git diff main origin/develop -- <ruta>`) y copia sin `.git` en `scratchpad\develop-src` para lectura y para el PoC de DX-002 |

Relación entre ramas (verificada con `git rev-list` y `git merge-base`):

- `main` es ancestro directo de `develop`: `merge-base` = `4c8631c`; `develop` está 99 commits por delante de `main` y 0 por detrás.
- El diff completo `main..develop` toca 1210 archivos (+117 776 / -5 530 líneas según `git diff --shortstat`), de los cuales una parte es documentación y binarios. Por ruta: `app/src` 471 archivos (+42 819 / -452), `app/test` 57 (+13 413 / -78), `app/prisma` 23 (+1 431 / -100), `app/scripts` 4, `specs` 46, `docs` 598. `.github/` no tiene diferencias.
- `develop` introduce, entre otros, los módulos `evidences`, `storage`, `reports`, `wellbeing`, `self-reports`, `promotions`, `condonation-plans`, `alert-actions`, `risk`, `academic-tracking`, la capa Redis (`app/src/database/redis/`), `/health/ready`, el esquema de validación de entorno (`config/env.schema.ts`) y el rol de BD `bdv_app` (script `grant-app-role.ts`). En `main` esos módulos no existen (solo existen sus tablas y triggers en BD).

## 2. Líneas en alcance y fórmula

Método: `wc -l` (saltos de línea) sobre los archivos versionados de cada categoría. En `main` se listó con `git ls-tree -r --name-only HEAD <ruta>` y se concatenó con `cat`; en `develop` se usó `find` sobre la copia exportada. Un archivo sin salto de línea final cuenta una línea menos; el error es de a lo sumo una línea por archivo. Estas cifras describen la **superficie disponible**, no las líneas efectivamente leídas por un revisor (la profundidad de lectura por área está en [audit-coverage.md](audit-coverage.md)).

Fórmula de "código en alcance" = `app/src` sin `*.spec.ts` + SQL de `app/prisma` + resto de `app/prisma` (schema, seed) + `app/scripts` + `.github` + archivos de infraestructura (`docker-compose.yml`, `.env.example`, `app/Dockerfile`, `app/package.json`, `.gitignore`, `app/.dockerignore`, `.gitleaksignore`, `sonar-project.properties`).

| Categoría                                                                                | `main` (archivos / líneas) | `develop` (archivos / líneas)                                    |
| ---------------------------------------------------------------------------------------- | -------------------------- | ---------------------------------------------------------------- |
| `app/src` sin specs (`*.ts`)                                                             | 260 / 14 800               | 569 / 45 058                                                     |
| Migraciones y seeds SQL (`app/prisma/**/*.sql`)                                          | 19 / 2 490                 | 38 / 3 494                                                       |
| `schema.prisma`, `seed.ts`, `migration_lock.toml`                                        | 5 / 1 266                  | no desglosado en archivos / 1 593                                |
| `app/scripts`                                                                            | 3 / 284                    | 5 / 412                                                          |
| `.github` (workflows, CODEOWNERS, SECURITY.md, plantillas)                               | 14 / 542                   | 14 / 542 (idéntico a `main`)                                     |
| Infraestructura (compose, env de ejemplo, Dockerfile, package.json, ignore files, sonar) | 8 / 482                    | 8 / 608                                                          |
| **Código en alcance (suma)**                                                             | **19 864**                 | **51 707**                                                       |
| Pruebas: specs unitarios en `app/src` (`*.spec.ts`)                                      | 59 / 7 057                 | 134 / 19 166                                                     |
| Pruebas: `app/test` (e2e, integración, soporte)                                          | 37 / 6 401                 | 72 / 19 974                                                      |
| Documentación de contraste (`specs/`)                                                    | 36 / 1 562                 | 66 / 4 068                                                       |
| Documentación de contraste (`docs/`, sin `openapi.json`)                                 | 26 / 5 295                 | 622 archivos (incluye binarios e imágenes; líneas no calculadas) |
| `docs/openapi.json` (generado, solo contrastado)                                         | 1 / 11 604                 | 1 (no se contó)                                                  |
| `app/package-lock.json` (análisis programático)                                          | 1 / 18 151                 | 1 (no se contó)                                                  |

Comprobaciones de la suma: `main` 14 800 + 2 490 + 1 266 + 284 + 542 + 482 = 19 864; `develop` 45 058 + 3 494 + 1 593 + 412 + 542 + 608 = 51 707. Pruebas en `main`: 7 057 + 6 401 = 13 458; en `develop`: 19 166 + 19 974 = 39 140. `sonar-project.properties` es idéntico en ambas ramas.

Conteo de rutas HTTP (extraído por script que lee los decoradores `@Get/@Post/@Patch` de los controladores; ver [attack-surface.md](attack-surface.md)):

| Rama      | Operaciones Nest `/api/v1` | Salud                          | Total decoradores | Operaciones en `docs/openapi.json` |
| --------- | -------------------------- | ------------------------------ | ----------------- | ---------------------------------- |
| `main`    | 53                         | 1 (`/health`)                  | 54                | 54                                 |
| `develop` | 132                        | 2 (`/health`, `/health/ready`) | 134               | 134                                |

Nota: el borrador `api.md` indica 53 operaciones; el contraste con el OpenAPI de `main` da 54 porque incluye `/health`. No hay endpoints `DELETE` en ninguna de las dos ramas.

## 3. Archivos y áreas revisadas

La lista detallada por agente está en cada borrador; aquí se resume el alcance efectivo. Profundidad por área: [audit-coverage.md](audit-coverage.md).

### 3.1 `main` @ `4c8631c`

- Arranque y configuración: `main.ts`, `app.setup.ts`, `app.module.ts`, `config/*` (csrf, throttle, dev-origins, swagger, password-reset, configuration).
- Identidad y sesión: todo `modules/auth/**`, `modules/users/**`, `modules/password-recovery/**`, guards, decoradores, `common/enums/index.ts`, `AccessPolicy`, `ScopeService`, `AuthenticatedUserService`, `prisma/seed.ts`.
- API y archivos: controladores, esquemas Zod, DAOs y servicios de `beneficiaries` (incluido el importador XLSX: `xlsx-reader.ts`, `xml-scanner.ts`), `ies`, `programs`, `academic-periods`, `grading-models`, `dashboard`, `audit`, `health`, `mail`.
- Base de datos: `schema.prisma` público y tenant, las 12 migraciones públicas y 5 migraciones tenant, `seeds/*.sql`, `src/database/*`, `scripts/migrate-tenants.ts`, `prisma.config.ts`.
- DevSecOps: `.github/workflows/*` (codeql, commit-validation, quality-gate, release, security, sonarqube), `CODEOWNERS`, `SECURITY.md`, `.gitleaksignore`, `app/Dockerfile`, `docker-compose.yml`, `.env.example`, `.gitignore`, `package.json`, `package-lock.json`, hooks husky, consultas a la API de GitHub (`gh`).
- Logging, privacidad y QA: `modules/audit`, `AuditInterceptor`, utilidades de saneamiento, `mail.service.ts`, mappers de respuesta, inventario de pruebas.
- Contraste documental: `specs/security.md`, `specs/api.md`, `docs/diseno-funcional/diseno-funcional-v1.0.md`, README.

### 3.2 `develop` @ `f967dee`

- Módulos nuevos o muy modificados, con revisión de código (la profundidad por módulo está en [audit-coverage.md](audit-coverage.md); algunos se leyeron solo en parte): `evidences`, `storage`, `reports`, `wellbeing`, `self-reports`, `promotions`, `condonation-plans`, `alert-actions`, `risk`, y las partes nuevas de `academic-tracking`, `beneficiaries`, `dashboard`, `audit`, `users`, `ies`, `notifications`.
- Redis y plataforma: `app/src/database/redis/*`, `config/{throttle,rate-limits,env.schema,file-storage,report-exports}.ts`, `main.ts`, `app.setup.ts`, `modules/health/*`, `modules/auth/{config,services,setup,controllers}` (diffs), `docker-compose.yml`, `app/Dockerfile`, `.env.example`, `scripts/grant-app-role.ts`, migración `20261221200000_redis_fallbacks`, `specs/features/platform-security/*`.
- Privacidad en `develop`: `prisma/tenant/schema.prisma` completo, migraciones del banco de preguntas, `specs/features/wellbeing/*`, `docs/business/overview.md`, `docs/security-audit/2026-12-22/*` del propio equipo (como contraste).
- Dependencias: `npm audit --package-lock-only` sobre `develop`.
- PoC de DX-002: ejecutado con la función real `checkPdf` y `fflate 0.8.4` instalado en `scratchpad\poc-pdf` (fuera del repositorio).

## 4. Excluido y motivo

| Elemento                                                                                                                                             | Motivo                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/node_modules` (no existe en el checkout de `main`; tampoco en la copia de `develop`)                                                            | No se instaló nada (auditoría de solo lectura). Imposible leer el código de better-auth 1.7.30, `@nestjs/authentication` 1.0.0, `@nestjs/authorization` 1.0.0, csrf-csrf 4.1.0, `@nestjs/throttler` 6.8.0, zod, multer, fflate, `@prisma/adapter-pg`. Todo comportamiento de esas librerías no visible en el repositorio se marca Potencial o No verificado |
| Ejecución de pruebas unitarias, e2e e integración                                                                                                    | Sin `node_modules`; además las suites e2e/integración requieren Docker y Testcontainers (el daemon estaba apagado)                                                                                                                                                                                                                                          |
| Frontend                                                                                                                                             | No existe en el repositorio. Los atributos efectivos de cookie, la topología same-site y el comportamiento del cliente no se pudieron evaluar                                                                                                                                                                                                               |
| Producción real (Dokploy/Traefik, TLS, dominios, variables de entorno, redes, volúmenes, backups, roles reales de PostgreSQL, Redis real, SMTP real) | No hay manifiestos de despliegue en el repositorio ni acceso a servidores                                                                                                                                                                                                                                                                                   |
| Configuración de la organización en GitHub (protección de ramas, rulesets, secretos de organización, ajustes de Actions, protección de tags)         | Sin permisos de administrador; `gh api` devolvió 404/403. Ver DO-002                                                                                                                                                                                                                                                                                        |
| `docs/openapi.json` (11 604 líneas en `main`)                                                                                                        | Archivo generado; solo se contrastó el inventario de rutas y códigos de respuesta, no byte a byte                                                                                                                                                                                                                                                           |
| `docs/user-guide/manual-de-usuario.pdf` (≈18 MB, en `develop`)                                                                                       | Binario no revisado; no se verificó que no contenga datos reales (DP-016)                                                                                                                                                                                                                                                                                   |
| `app/package-lock.json`                                                                                                                              | Analizado programáticamente (integridad, registros, scripts de instalación) y con `npm audit`; no se leyó línea a línea                                                                                                                                                                                                                                     |
| Volcados reales de datos y backups                                                                                                                   | No existen en el alcance                                                                                                                                                                                                                                                                                                                                    |
| Verificación jurídica (Ley 1581 de 2012, Decreto 1377 de 2013)                                                                                       | Las fuentes oficiales no respondieron (timeout y certificado no verificable); las referencias son de conocimiento general y no constituyen asesoría jurídica                                                                                                                                                                                                |
| Pruebas dinámicas (DAST, fuzzing, carga, pentest, ingeniería social)                                                                                 | Fuera del diseño de esta fase                                                                                                                                                                                                                                                                                                                               |

## 5. Ramas dentro y fuera de alcance

Dentro de alcance: `main` y `origin/develop`.

Ramas remotas existentes, todas fuera de alcance como objeto independiente. Verificado con `git rev-list --count origin/develop..<rama>` = 0 en todas: no tienen commits que no estén ya en `develop`, de modo que su contenido queda cubierto por la auditoría de `develop` en la fecha indicada.

| Rama remota                          | SHA       | Commits sobre `main` | Commits que no están en `develop` |
| ------------------------------------ | --------- | -------------------- | --------------------------------- |
| `origin/docs/reverse-engineering`    | `c3b6f2a` | 95                   | 0                                 |
| `origin/docs/user-guide`             | `c5bb118` | 98                   | 0                                 |
| `origin/feature/Reports-and-Exports` | `dc2f809` | 63                   | 0                                 |
| `origin/feature/hu-16-evidences-mvp` | `b7e8c11` | 74                   | 0                                 |
| `origin/feature/mvp-pendientes`      | `1fb824f` | 81                   | 0                                 |
| `origin/fix/hu-06-beneficiaries`     | `2b66389` | 61                   | 0                                 |
| `origin/fix/hu-12-wellbeing`         | `ccb0f76` | 60                   | 0                                 |
| `origin/fix/hu-14-self-reports`      | `67cc619` | 86                   | 0                                 |
| `origin/fix/security-audit`          | `433014b` | 94                   | 0                                 |

`origin/fix/security-audit` (commits `52de9c6` y `433014b`) es el origen de buena parte de los controles de seguridad de `develop` (límite de login, Redis, rol `bdv_app`, esquema de entorno).

Cualquier commit futuro en `main` o `develop` posterior a las referencias de arriba, pull requests abiertos y ramas locales no publicadas quedan fuera de alcance. No hay etiquetas (`git tag` vacío).

## 6. Restricciones y supuestos

1. Auditoría autorizada y de solo lectura; los únicos archivos creados son documentos bajo `docs/security-audit/2026-12-22/` y artefactos temporales en el directorio de trabajo de la sesión.
2. No se imprimen valores de secretos. Los únicos valores mencionados son los que `.env.example` publica a propósito como valores de desarrollo, y no se reproducen aquí.
3. `gh` operó con una sesión sin permisos de administración; los 404/403 no distinguen "no configurado" de "sin permiso".
4. Los comportamientos de fallo de Redis y PostgreSQL en `develop` se deducen del código, no de ejecución.
5. La numeración de líneas citada en los borradores corresponde a los commits indicados y puede desplazarse en commits posteriores.
