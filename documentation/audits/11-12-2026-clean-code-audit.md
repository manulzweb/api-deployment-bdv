# Auditoría de clean code y buenas prácticas — PR #4

- **Rama:** `refactor/integrate-user-stories`, que se fusionará en `develop`.
- **Alcance:** las correcciones de calidad. La persistencia en PostgreSQL de IES y periodos (IES-007 y PER-009) salió de este PR porque es trabajo de las historias HU-01 y HU-05; quedó, sin fusionar, en la rama `feature/prisma-persistence-ies-periods`.
- **Cómo se midió:** un script recorre el AST de TypeScript de los 132 archivos de `src/` (sin pruebas ni código generado, unas 5.000 líneas y 243 funciones). Después se revisó a mano cada caso marcado.

## Veredicto

**Aplica.** El código sigue las buenas prácticas de forma consistente. Las mejoras R1 a R5 ya están aplicadas en este PR; R6 queda para los dueños de HU-01 y HU-05 (ver "Recomendaciones").

## Resumen por práctica

| #   | Práctica                                   | Resultado               | Evidencia                                                                                                         |
| --- | ------------------------------------------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1   | Cláusulas de guarda y retorno temprano     | Aplica                  | 0 `else` en 132 archivos (R1); ningún `else if`, `if` anidado en 3 niveles ni ternario anidado                    |
| 2   | Funciones cortas, una sola responsabilidad | Aplica                  | 6 de 243 funciones superan 30 líneas y todas son configuración o plantillas (R2)                                  |
| 3   | Pocos parámetros                           | Aplica                  | 3 funciones con 4 parámetros; ninguna con más                                                                     |
| 4   | Nombres que explican la intención          | Aplica                  | Código en inglés; enums en vez de cadenas sueltas                                                                 |
| 5   | SOLID                                      | Aplica, con 1 pendiente | Puertos abstractos e inyección de dependencias; dos puertos de bitácora (OOP-001, de los dueños de las historias) |
| 6   | Patrones de NestJS                         | Aplica                  | Módulos, DI, guard, interceptor, pipe Zod, DTO y mappers                                                          |
| 7   | Manejo de errores                          | Aplica                  | Excepciones HTTP con mensaje claro; cada `catch` está justificado                                                 |
| 8   | Tipado estricto                            | Aplica                  | 0 `any`, 0 `!`, 0 `let`, 14 `as` en los bordes                                                                    |
| 9   | Sin valores mágicos                        | Aplica                  | `RESET_LINK_TTL_MINUTES` y `COHORT_YEAR_RANGE` (R3, R4)                                                           |
| 10  | Sin código muerto                          | Aplica                  | knip sin hallazgos; quitada la clave `database` sin uso (R5)                                                      |
| 11  | Comentarios que explican el porqué         | Aplica                  | JSDoc en inglés; los comentarios explican decisiones, no repiten el código                                        |
| 12  | Pruebas                                    | Aplica                  | 168 unitarias (90,6 % de líneas), 35 e2e y la de integración de la imagen Docker                                  |
| 13  | Estilo uniforme y automático               | Aplica                  | prettier, ESLint, oxlint, cspell, knip y `check:structure` en verde y en el CI                                    |

## 1. Cláusulas de guarda (guard clauses)

La regla: primero se descartan los casos inválidos, del problema más general al más específico, cada uno con su `return` o su `throw`. Así el camino normal queda al final, sin anidar.

**Se cumple.** En todo `src/` hay un solo `else`, ningún `else if`, ningún `if` anidado en tres niveles y ningún ternario dentro de otro.

Ejemplo de filtros ordenados, en `src/modules/auth/services/authenticated-user.service.ts:35`:

```ts
const session = await this.sessions.findById(sessionId);
if (!session) return null; // 1. no hay sesión
if (session.userId !== userId) return null; // 2. es de otra persona
if (session.expiresAt.getTime() <= Date.now()) return null; // 3. venció

const record = await this.users.findById(userId);
if (!record) return null; // 4. no hay usuario
const validated = userRecordSchema.safeParse(record);
if (!validated.success) throw misconfiguredAccount('…'); // 5. rol desconocido

return { … }; // camino normal, sin anidar
```

Las reglas de negocio usan funciones guardianas que solo lanzan la excepción y no devuelven nada:

- `assertCoherentCalendar` y `assertWindowsFit` (`academic-periods/rules/period-calendar.ts`);
- `assertCalendarIsEditable` y `assertCodeIsAvailable` (`academic-periods.service.ts`);
- `assertNotClosedForIes` (`period-ies.service.ts`);
- `ScopeService.assertIesAccess` (`auth/services/scope.service.ts`).

La única excepción era `describeChange` (`src/common/utils/audited-request.ts`). Ya no tiene `else`: el resumen del resultado pasó a `summarizeResult`, con cláusulas de guarda (R1).

## 2. Funciones cortas y responsabilidad única

`configureSecurity` y `configureCsrf` ya están divididas (R2):

- `configureSecurity` (`src/app.setup.ts`) solo encadena pasos con nombre: `readSecuritySettings` (lee y valida con cláusulas de guarda), `securityHeaders`, `corsOptions`, `cookieParser` y `configureCsrf`.
- `configureCsrf` pasó a `src/config/csrf.ts` y se compone de `assignClientId`, `serveCsrfToken` y `sendCsrfError`. Recibe las rutas exentas como parámetro, así que no depende de las rutas de auth.

Quedan 6 funciones de más de 30 líneas, todas aceptables:

| Función                                                  | Líneas | Valoración                                                                |
| -------------------------------------------------------- | -----: | ------------------------------------------------------------------------- |
| `createBetterAuth` (`auth/config/better-auth.config.ts`) |     57 | Objeto de configuración declarativo                                       |
| fábrica de `MailModule` (`mail/mail.module.ts`)          |     52 | Configuración declarativa                                                 |
| `sendPasswordRecoveryEmail` (`mail/mail.service.ts`)     |     49 | Casi todo es la plantilla HTML; se podría mover a un archivo de plantilla |
| `AuthModule.forRoot` (`auth/auth.module.ts`)             |     40 | Lista de proveedores                                                      |
| `AuthenticatedUserService.find`                          |     33 | Es el ejemplo de cláusulas de guarda de arriba                            |
| `PasswordResetNotifier.onModuleInit`                     |     32 | Registra dos callbacks con su `try/catch`                                 |

En cuanto a responsabilidad única:

- el servicio de periodos, que tenía 747 líneas, está dividido en tres servicios: alta y edición, ciclo de vida y excepciones por IES;
- las reglas de calendario son funciones puras en `rules/`;
- los controladores solo enrutan y mapean;
- el archivo más largo es `academic-periods.controller.ts`, con 262 líneas, y casi todas son decoradores de Swagger.

## 3. Parámetros

Ninguna función recibe más de 4 parámetros, y solo 3 reciben 4:

- `AuditInterceptor.record`;
- `PeriodIesService.save`;
- `IesService.applyChanges`.

El manejador de errores de CSRF también recibe 4, pero esa firma la impone Express.

Los dos servicios ya agrupan el autor y el contexto en un objeto (`ChangeContext` y `author`). No hace falta cambiar nada.

## 4. Nombres

- Identificadores, rutas, campos de la API y mensajes en inglés; la documentación, en español.
- Los estados y roles son enums (`IesStatus`, `PeriodStatus`, `Role` y `Permission`), no cadenas repetidas.
- Los nombres dicen qué hacen y no cómo: `getEffectiveDeadline`, `canWriteGrades`, `assertNotClosedForIes`, `restrictToScope` y `toPage`.

## 5. SOLID

- **S, responsabilidad única:**
  - un servicio por responsabilidad;
  - los mappers solo convierten (lo exige `check:structure`, regla i);
  - las reglas puras están en `rules/`.
- **O, abierto/cerrado:** cambiar el almacenamiento solo cambia el enlace del DAO en el módulo. La rama `feature/prisma-persistence-ies-periods` lo demuestra: no toca ningún servicio.
- **L, sustitución de Liskov:** los DAO en memoria y las implementaciones de prueba (`FakeTransactionRunner`, `RecordingAuditLogger`) sustituyen a los puertos sin cambiar los servicios.
- **I, segregación de interfaces:** puertos pequeños de un solo método (`TransactionRunner.run`, `AuditLogger.record`, `EventPublisher.publish`).
- **D, inversión de dependencias:**
  - los servicios dependen de DAO abstractos (`IesDao`, `AcademicPeriodDao`, `PeriodIesConfigDao`), no de Prisma;
  - `common/` no depende de `modules/` (`check:structure`, regla h).
- **Pendiente (OOP-001):** hay dos puertos para escribir en la bitácora, `AuditLogger` y `AuditLogWriter`. Unificarlos va junto con la persistencia, así que queda para los dueños de HU-01 y HU-05 (está resuelto en la rama aparte).

## 6. Patrones de NestJS

- Un módulo por funcionalidad en `src/modules/`, y lo compartido en `src/common/`, ordenado por tipo como en fleet-core-api.
- Inyección de dependencias con clases abstractas como token.
- Autorización con `@nestjs/authorization`: guard global, denegado por defecto, y `@RequirePermission` o `@Can.Anyone()` en cada ruta.
- Validación global con `StandardSchemaValidationPipe` y esquemas Zod estrictos; los DTO son `z.infer`.
- Interceptor global de bitácora con el decorador `@Auditable`.
- Mappers de entidad a DTO de respuesta, usados en los controladores.

## 7. Manejo de errores

- Las reglas lanzan la excepción HTTP adecuada (400, 403, 404 o 409) con un mensaje que dice qué hacer.
- Fuera del alcance del usuario se responde 404, para no revelar si el registro existe.
- Hay 6 `catch` y todos tienen una razón escrita:
  - el correo de recuperación no revela si el email existe;
  - un fallo de la bitácora no deshace el cambio de contraseña;
  - el token inválido no revela por qué falló.
- Ningún `catch` está vacío ni oculta errores sin dejar registro.

## 8. Tipado

- 0 `any`, 0 aserciones `!`, 0 `let`.
- 14 `as`, todos en los bordes: JSON de Prisma, cookies firmadas y valores de configuración.
- El `switch` de `IesService.findAll` (`ies.service.ts:63`) no tiene `default`, pero cubre todos los tipos de alcance y TypeScript avisa si se añade uno. Es correcto.

## 9. Valores mágicos

- La duración del enlace de recuperación es `RESET_LINK_TTL_MINUTES` (`src/config/password-reset.ts`). La usan better-auth (`* 60` segundos), el correo y la descripción de Swagger, así que ya no pueden desincronizarse (R3).
- El rango del año de cohorte es `COHORT_YEAR_RANGE`, en `beneficiaries/schemas/cohort-year.schema.ts`. Lo usan los dos esquemas y Swagger mediante `cohortYearSchema` (R4).
- Los valores de seguridad también tienen nombre: `MIN_SECRET_LENGTH` y `ONE_YEAR_IN_SECONDS` (`src/app.setup.ts`).

## 10. Código muerto

- knip no encuentra exportaciones ni dependencias sin uso.
- Se quitó de `src/config/configuration.ts` la clave `database` (`POSTGRES_*`), que nadie leía: Prisma usa `DATABASE_URL` (R5). Las variables `POSTGRES_*` siguen en `.env.example` porque las usa `docker-compose.yml`.

## 11. Nombres de la capa de datos: DAO

Como en fleet-core-api, la capa de datos se llama DAO: `dao/<entidad>.dao.ts` con la clase `<Entidad>Dao`.

| Antes                                                                                         | Ahora                                                                  |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `ies/repositories/ies.repository.ts` (`IesRepository`)                                        | `ies/dao/ies.dao.ts` (`IesDao`)                                        |
| `academic-periods/repositories/academic-periods.repository.ts` (`AcademicPeriodsRepository`)  | `academic-periods/dao/academic-period.dao.ts` (`AcademicPeriodDao`)    |
| `academic-periods/repositories/period-ies-config.repository.ts` (`PeriodIesConfigRepository`) | `academic-periods/dao/period-ies-config.dao.ts` (`PeriodIesConfigDao`) |
| `auth/repositories/session.repository.ts` (`SessionRepository`)                               | `auth/dao/session.dao.ts` (`SessionDao`)                               |
| `auth/repositories/user.repository.ts` (`UserRepository`)                                     | `auth/dao/user.dao.ts` (`UserDao`)                                     |

Las versiones en memoria siguen el mismo patrón (`InMemoryIesDao`, `InMemoryAcademicPeriodDao`, `InMemoryPeriodIesConfigDao`). `check:structure` comprueba las reglas sobre `dao/`.

## Recomendaciones

R1 a R5 están aplicadas en este PR; R6 queda fuera:

- **R1 (aplicada):** `describeChange` sin `else`, con `summarizeResult` y cláusulas de guarda.
- **R2 (aplicada):** `configureSecurity` y `configureCsrf` divididas en funciones de un solo paso; el CSRF vive en `src/config/csrf.ts`.
- **R3 (aplicada):** `RESET_LINK_TTL_MINUTES` para la duración del enlace de recuperación.
- **R4 (aplicada):** `COHORT_YEAR_RANGE` y `cohortYearSchema` para el año de cohorte.
- **R5 (aplicada):** quitada la clave `database` sin uso de `configuration.ts`.
- **R6 (fuera de este PR):** OOP-001 (unificar los puertos de bitácora) y ARCH-001 (persistencia) quedan para los dueños de HU-01 y HU-05; la propuesta está en `feature/prisma-persistence-ies-periods`.

## Árbol del PR

Archivos versionados de la rama, sin `src/generated/`. `[+]` marca los archivos añadidos respecto a `develop` y `[~]` los modificados; los que no llevan marca no cambian.

<!-- cspell:disable -->

```text
bdv-backend/
├── .github/
│   ├── workflows/
│   │   ├── codeql.yml
│   │   ├── commit-validation.yml
│   │   ├── quality-gate.yml [~]
│   │   ├── security.yml
│   │   └── sonarqube.yml [~]
│   └── CODEOWNERS
├── .husky/
│   ├── commit-msg
│   ├── pre-commit
│   └── pre-push
├── docs/
│   ├── adr/
│   │   ├── ADR-001-ies-ports-and-deferred-validation.md [+]
│   │   ├── ADR-002-academic-periods-ports-and-lifecycle.md [+]
│   │   └── ADR-003-shared-ports-and-zod.md [+]
│   ├── diseno-funcional-v1.0.md [+]
│   ├── hu-01-ies.md [+]
│   ├── hu-05-periodos-academicos.md [+]
│   ├── hu-06-registro-administracion-beneficiarios.md [+]
│   ├── hu-24-recuperacion-contrasena.md [+]
│   └── openapi.json [~]
├── documentation/
│   ├── audits/
│   │   ├── 11-12-2026-clean-code-audit.md [+]
│   │   └── 11-12-2026-nestjs-code-audit.md [+]
│   └── changelog/
│       ├── 10-12-2026-changelog.md [+]
│       └── 11-12-2026-changelog.md [+]
├── prisma/
│   ├── migrations/
│   │   ├── 20261210000000_auth/
│   │   │   └── migration.sql [+]
│   │   ├── 20261210162233_audit_logs/
│   │   │   └── migration.sql [+]
│   │   ├── 20261211120000_english_roles/
│   │   │   └── migration.sql [+]
│   │   └── migration_lock.toml [+]
│   └── schema.prisma [+]
├── scripts/
│   └── check-structure.sh [+]
├── specs/
│   ├── decisions/
│   │   └── spec-discrepancies.md [+]
│   ├── features/
│   │   ├── academic-periods/
│   │   │   ├── plan.md [+]
│   │   │   ├── spec.md [+]
│   │   │   └── tasks.md [+]
│   │   ├── audit-log/
│   │   │   ├── plan.md [+]
│   │   │   ├── spec.md [+]
│   │   │   └── tasks.md [+]
│   │   ├── authentication/
│   │   │   ├── plan.md [+]
│   │   │   ├── spec.md [+]
│   │   │   └── tasks.md [+]
│   │   ├── beneficiaries/
│   │   │   ├── plan.md [+]
│   │   │   ├── spec.md [+]
│   │   │   └── tasks.md [+]
│   │   ├── ies/
│   │   │   ├── plan.md [+]
│   │   │   ├── spec.md [+]
│   │   │   └── tasks.md [+]
│   │   ├── password-recovery/
│   │   │   ├── plan.md [+]
│   │   │   ├── spec.md [+]
│   │   │   └── tasks.md [+]
│   │   └── documentation.md [+]
│   ├── api.md [+]
│   ├── architecture.md [+]
│   ├── constitution.md [+]
│   ├── database.md [+]
│   ├── implementation-plan.md [+]
│   ├── requirements.md [+]
│   ├── security.md [+]
│   ├── seeders.md [+]
│   └── testing.md [+]
├── src/
│   ├── common/
│   │   ├── decorators/
│   │   │   ├── auditable.decorator.ts [+]
│   │   │   ├── auth-user.ts [+]
│   │   │   ├── index.ts [+]
│   │   │   └── require-permission.decorator.ts [+]
│   │   ├── dto/
│   │   │   ├── page.ts [+]
│   │   │   └── pagination-query.dto.ts [+]
│   │   ├── entities/
│   │   │   └── base.entity.ts [+]
│   │   ├── enums/
│   │   │   └── index.ts [+]
│   │   ├── guards/
│   │   │   ├── access.policy.spec.ts [+]
│   │   │   └── access.policy.ts [+]
│   │   ├── interceptors/
│   │   │   └── audit.interceptor.ts [+]
│   │   ├── ports/
│   │   │   ├── audit-log-writer.ts [+]
│   │   │   ├── audit-logger.ts [+]
│   │   │   ├── event-publisher.ts [+]
│   │   │   ├── in-memory-transaction-runner.ts [+]
│   │   │   ├── noop-audit-logger.ts [+]
│   │   │   ├── noop-event-publisher.ts [+]
│   │   │   └── transaction-runner.ts [+]
│   │   ├── schemas/
│   │   │   ├── date.schema.spec.ts [+]
│   │   │   ├── date.schema.ts [+]
│   │   │   ├── pagination.schema.ts [+]
│   │   │   └── text.schema.ts [+]
│   │   ├── utils/
│   │   │   ├── audited-request.spec.ts [+]
│   │   │   ├── audited-request.ts [+]
│   │   │   ├── error-details.spec.ts [+]
│   │   │   ├── error-details.ts [+]
│   │   │   ├── in-memory-store.ts [+]
│   │   │   ├── sanitize-audit-value.spec.ts [+]
│   │   │   ├── sanitize-audit-value.ts [+]
│   │   │   ├── to-page.spec.ts [+]
│   │   │   └── to-page.ts [+]
│   │   └── common.module.ts [+]
│   ├── config/
│   │   ├── configuration.ts [+]
│   │   ├── csrf.ts [+]
│   │   ├── password-reset.ts [+]
│   │   ├── swagger.config.ts [+]
│   │   └── throttle.ts [+]
│   ├── database/
│   │   ├── prisma.module.ts [+]
│   │   └── prisma.service.ts [+]
│   ├── images/
│   │   └── logo_alcaldia.png [+]
│   ├── modules/
│   │   ├── academic-periods/
│   │   │   ├── dao/
│   │   │   │   ├── academic-period.dao.ts [+]
│   │   │   │   ├── in-memory-academic-period.dao.ts [+]
│   │   │   │   ├── in-memory-period-ies-config.dao.ts [+]
│   │   │   │   └── period-ies-config.dao.ts [+]
│   │   │   ├── dto/
│   │   │   │   ├── close-period.dto.ts [+]
│   │   │   │   ├── create-period.dto.ts [+]
│   │   │   │   ├── extend-deadline.dto.ts [+]
│   │   │   │   ├── period-query.dto.ts [+]
│   │   │   │   ├── period-response.dto.ts [+]
│   │   │   │   ├── reopen-period.dto.ts [+]
│   │   │   │   └── update-period.dto.ts [+]
│   │   │   ├── mapper/
│   │   │   │   ├── period.mapper.spec.ts [+]
│   │   │   │   └── period.mapper.ts [+]
│   │   │   ├── rules/
│   │   │   │   ├── effective-deadline.ts [+]
│   │   │   │   ├── period-calendar.spec.ts [+]
│   │   │   │   └── period-calendar.ts [+]
│   │   │   ├── schemas/
│   │   │   │   ├── close-period.schema.ts [+]
│   │   │   │   ├── create-period.schema.ts [+]
│   │   │   │   ├── extend-deadline.schema.ts [+]
│   │   │   │   ├── period-query.schema.ts [+]
│   │   │   │   ├── period-response.schema.ts [+]
│   │   │   │   ├── reopen-period.schema.ts [+]
│   │   │   │   └── update-period.schema.ts [+]
│   │   │   ├── services/
│   │   │   │   ├── academic-periods.service.ts [+]
│   │   │   │   ├── period-ies.service.ts [+]
│   │   │   │   ├── period-lifecycle.service.ts [+]
│   │   │   │   └── periods.spec.ts [+]
│   │   │   ├── academic-periods.controller.ts [+]
│   │   │   ├── academic-periods.module.ts [+]
│   │   │   └── academic-periods.types.ts [+]
│   │   ├── audit/
│   │   │   ├── dto/
│   │   │   │   ├── audit-log-query.dto.ts [+]
│   │   │   │   └── audit-log-response.dto.ts [+]
│   │   │   ├── mapper/
│   │   │   │   ├── audit-log.mapper.spec.ts [+]
│   │   │   │   └── audit-log.mapper.ts [+]
│   │   │   ├── schemas/
│   │   │   │   ├── audit-log-page.schema.ts [+]
│   │   │   │   └── audit-log-query.schema.ts [+]
│   │   │   ├── audit.controller.ts [+]
│   │   │   ├── audit.module.ts [+]
│   │   │   └── audit.service.ts [+]
│   │   ├── auth/
│   │   │   ├── config/
│   │   │   │   ├── auth.config.spec.ts [+]
│   │   │   │   ├── auth.config.ts [+]
│   │   │   │   ├── better-auth.config.ts [+]
│   │   │   │   └── password-reset-hooks.ts [+]
│   │   │   ├── constants/
│   │   │   │   └── auth.tokens.ts [+]
│   │   │   ├── controllers/
│   │   │   │   ├── auth.controller.spec.ts [+]
│   │   │   │   └── auth.controller.ts [+]
│   │   │   ├── dao/
│   │   │   │   ├── session.dao.ts [+]
│   │   │   │   └── user.dao.ts [+]
│   │   │   ├── interfaces/
│   │   │   │   └── records.interface.ts [+]
│   │   │   ├── providers/
│   │   │   │   └── jwt-signature.provider.ts [+]
│   │   │   ├── schemas/
│   │   │   │   ├── login.schema.ts [+]
│   │   │   │   └── user-record.schema.ts [+]
│   │   │   ├── services/
│   │   │   │   ├── authenticated-user.service.ts [+]
│   │   │   │   └── scope.service.ts [+]
│   │   │   ├── setup/
│   │   │   │   └── mount-better-auth.ts [+]
│   │   │   ├── auth.integration.spec.ts [+]
│   │   │   ├── auth.module.ts [+]
│   │   │   ├── index.ts [+]
│   │   │   └── README.md [+]
│   │   ├── beneficiaries/
│   │   │   ├── dto/
│   │   │   │   ├── beneficiary-id.dto.ts [+]
│   │   │   │   ├── beneficiary-list-response.dto.ts [+]
│   │   │   │   ├── beneficiary-query.dto.ts [+]
│   │   │   │   ├── beneficiary-response.dto.ts [+]
│   │   │   │   ├── create-beneficiary.dto.ts [+]
│   │   │   │   ├── update-beneficiary-status.dto.ts [+]
│   │   │   │   └── update-beneficiary.dto.ts [+]
│   │   │   ├── schemas/
│   │   │   │   ├── beneficiary-error.schema.spec.ts [+]
│   │   │   │   ├── beneficiary-error.schema.ts [+]
│   │   │   │   ├── beneficiary-id.schema.spec.ts [+]
│   │   │   │   ├── beneficiary-id.schema.ts [+]
│   │   │   │   ├── beneficiary-list-response.schema.spec.ts [+]
│   │   │   │   ├── beneficiary-list-response.schema.ts [+]
│   │   │   │   ├── beneficiary-query.schema.spec.ts [+]
│   │   │   │   ├── beneficiary-query.schema.ts [+]
│   │   │   │   ├── beneficiary-response.schema.spec.ts [+]
│   │   │   │   ├── beneficiary-response.schema.ts [+]
│   │   │   │   ├── cohort-year.schema.ts [+]
│   │   │   │   ├── create-beneficiary.schema.spec.ts [+]
│   │   │   │   ├── create-beneficiary.schema.ts [+]
│   │   │   │   ├── update-beneficiary-status.schema.spec.ts [+]
│   │   │   │   ├── update-beneficiary-status.schema.ts [+]
│   │   │   │   ├── update-beneficiary.schema.spec.ts [+]
│   │   │   │   └── update-beneficiary.schema.ts [+]
│   │   │   ├── beneficiaries.controller.spec.ts [+]
│   │   │   ├── beneficiaries.controller.ts [+]
│   │   │   ├── beneficiaries.module.ts [+]
│   │   │   ├── beneficiaries.service.spec.ts [+]
│   │   │   └── beneficiaries.service.ts [+]
│   │   ├── ies/
│   │   │   ├── dao/
│   │   │   │   ├── ies.dao.ts [+]
│   │   │   │   └── in-memory-ies.dao.ts [+]
│   │   │   ├── dto/
│   │   │   │   ├── create-ies.dto.ts [+]
│   │   │   │   ├── ies-query.dto.ts [+]
│   │   │   │   ├── ies-response.dto.ts [+]
│   │   │   │   └── update-ies.dto.ts [+]
│   │   │   ├── mapper/
│   │   │   │   ├── ies.mapper.spec.ts [+]
│   │   │   │   └── ies.mapper.ts [+]
│   │   │   ├── schemas/
│   │   │   │   ├── create-ies.schema.ts [+]
│   │   │   │   ├── ies-query.schema.ts [+]
│   │   │   │   ├── ies-response.schema.ts [+]
│   │   │   │   ├── ies.schemas.spec.ts [+]
│   │   │   │   └── update-ies.schema.ts [+]
│   │   │   ├── grading-model-availability.ts [+]
│   │   │   ├── ies.controller.ts [+]
│   │   │   ├── ies.module.ts [+]
│   │   │   ├── ies.service.spec.ts [+]
│   │   │   ├── ies.service.ts [+]
│   │   │   └── ies.types.ts [+]
│   │   ├── mail/
│   │   │   ├── mail.module.ts [+]
│   │   │   └── mail.service.ts [+]
│   │   └── password-recovery/
│   │       ├── dto/
│   │       │   ├── forgot-password.dto.ts [+]
│   │       │   ├── recovery-response.dto.ts [+]
│   │       │   └── reset-password.dto.ts [+]
│   │       ├── schemas/
│   │       │   ├── forgot-password.schema.ts [+]
│   │       │   ├── recovery-response.schema.ts [+]
│   │       │   └── reset-password.schema.ts [+]
│   │       ├── password-recovery.controller.ts [+]
│   │       ├── password-recovery.module.ts [+]
│   │       ├── password-recovery.service.ts [+]
│   │       └── password-reset-notifier.ts [+]
│   ├── app.module.ts [~]
│   ├── app.setup.ts [~]
│   ├── generate-openapi.ts [~]
│   └── main.ts [~]
├── test/
│   ├── support/
│   │   ├── recording-ports.ts [+]
│   │   ├── test-api.ts [+]
│   │   └── users.ts [+]
│   ├── academic-periods.e2e-spec.ts [+]
│   ├── app.e2e-spec.ts [~]
│   ├── app.integration-spec.ts [~]
│   ├── beneficiaries.e2e-spec.ts [+]
│   ├── csrf.e2e-spec.ts [+]
│   ├── ies.e2e-spec.ts [+]
│   └── password-recovery.e2e-spec.ts [+]
├── .dockerignore
├── .env.example [~]
├── .gitattributes
├── .gitignore [~]
├── .gitleaksignore [+]
├── .oxlintrc.json [~]
├── .prettierignore [+]
├── .prettierrc
├── .spectral.yaml
├── commitlint.config.mjs
├── cspell.json [~]
├── docker-compose.yml
├── Dockerfile
├── eslint.config.mjs [~]
├── knip.jsonc [~]
├── nest-cli.json [~]
├── package-lock.json [~]
├── package.json [~]
├── prisma.config.ts [+]
├── README.md [~]
├── skills-lock.json [+]
├── sonar-project.properties
├── tsconfig.build.json
├── tsconfig.json [~]
├── vitest.config.e2e.ts [~]
├── vitest.config.integration.ts
└── vitest.config.ts [~]
```

<!-- cspell:enable -->
