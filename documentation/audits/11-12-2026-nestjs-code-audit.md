# Auditoría de código NestJS

Hecha con la skill `nestjs-code-audit` (solo lectura). No se modificó código.

## Veredicto

- **Veredicto:** aprobado con riesgos.
- **Alcance:** todo el repositorio (184 archivos TypeScript).
- **Línea base:** monolito modular NestJS 12. Los módulos de `src/modules` usan puertos (clases abstractas) enlazados en `src/common`. La autenticación es better-auth con JWT y la autorización es deny-by-default. IES y periodos todavía guardan en memoria; la bitácora y la autenticación usan Prisma.
- **Revisión:** `refactor/integrate-user-stories` @ `43f701e`. Único cambio local: `skills-lock.json`, por la instalación de la skill.

## Controles de calidad

| Control              | Resultado    | Evidencia                                                                                                                 |
| -------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------- |
| TypeScript           | aprobado     | `tsc --noEmit --pretty false --incremental false`                                                                         |
| oxlint               | aprobado     | `oxlint --type-aware src/ test/`                                                                                          |
| ESLint               | falla        | `eslint . --no-fix --no-cache`: 1 error, en el script de la skill instalada, no en el código del proyecto (ver TOOL-001)  |
| Pruebas unitarias    | aprobado     | `vitest run`: 163/163                                                                                                     |
| Pruebas e2e          | aprobado     | `vitest run --config ./vitest.config.e2e.ts`: 31/31                                                                       |
| Integración (Docker) | no ejecutada | Levanta contenedores; última pasada verde en el commit `2dedbff`                                                          |
| Revisión semántica   | parcial      | Bootstrap, `common/`, auth, IES, periodos, bitácora y beneficiarios. Correo y recuperación de contraseña, solo por encima |

El recolector de la skill no pudo lanzar ESLint ni `tsc` en Windows (`spawnSync … .cmd EINVAL`), así que esos controles se corrieron a mano con los mismos argumentos.

## Resumen

| Dueño        | Crítico | Alto | Medio | Bajo |
| ------------ | ------: | ---: | ----: | ---: |
| Toolchain    |       0 |    0 |     0 |    1 |
| Arquitectura |       0 |    1 |     0 |    0 |
| Diseño OOP   |       0 |    0 |     1 |    0 |
| Runtime      |       0 |    0 |     1 |    0 |
| Seguridad    |       0 |    0 |     0 |    1 |
| Pruebas      |       0 |    0 |     0 |    0 |

## Hallazgos confirmados

### ARCH-001 [alto] IES y periodos no persisten ni dejan rastro en la bitácora — corregido

- **Evidencia:**
  - `src/modules/ies/ies.module.ts:17` enlaza `InMemoryIesRepository`.
  - `src/modules/academic-periods/academic-periods.module.ts:20-27` enlaza los dos repositorios en memoria.
  - `src/common/common.module.ts:12-13` enlaza `InMemoryTransactionRunner`, que no puede revertir, y `NoopAuditLogger`, que descarta los registros.
  - Esto se aplica en todos los entornos, producción incluida.
- **Impacto:**
  - Al reiniciar o redesplegar se pierden todas las IES y los periodos.
  - Con más de una réplica, cada instancia ve datos distintos.
  - Las altas, cambios, cierres y prórrogas no quedan en la bitácora, aunque el diseño funcional la exige.
  - Si falla un paso a mitad de una operación, no hay rollback.
  - Está documentado como provisional (`specs/database.md:43`, `specs/requirements.md` AUD-005), pero nada impide desplegarlo así.
- **Remedio mínimo:**
  - Implementar `PrismaIesRepository` y los repositorios Prisma de periodos, con su migración.
  - Enlazar `TransactionRunner` a `prisma.$transaction` y `AuditLogger` a `AuditService`.
  - Mientras tanto, hacer que el arranque falle en `NODE_ENV=production` si siguen enlazados los adaptadores en memoria.
- **Validación:** una prueba de integración con Testcontainers que cree una IES, reinicie el módulo y la vuelva a leer, y que verifique que hay una fila en `audit_logs`.

### OOP-001 [medio] Dos puertos para la misma responsabilidad: escribir en la bitácora — corregido

- **Evidencia:**
  - `src/common/ports/audit-logger.ts` (`AuditLogger`, usado por los servicios de IES y periodos, enlazado al Noop).
  - `src/common/ports/audit-log-writer.ts` (`AuditLogWriter`, usado por `AuditInterceptor` y enlazado a `AuditService` en `src/modules/audit/audit.module.ts`).
- **Impacto:**
  - Hay dos contratos y dos enlaces para lo mismo, y es fácil conectar uno y olvidar el otro (justo lo que pasa en ARCH-001).
  - Las dos firmas ya divergen: `AuditLogger.record` recibe `tx` y `AuditLogWriter.record` no.
- **Remedio mínimo:** dejar un solo puerto, con `tx` opcional, implementado por `AuditService`, y borrar `NoopAuditLogger`.
- **Validación:** `check:structure` y `knip` sin referencias al puerto eliminado; las pruebas de servicios siguen pasando con un doble del puerto único.

### RUN-001 [medio] Un plazo con solo fecha vence el día anterior en Colombia — corregido

- **Evidencia:**
  - `src/common/schemas/date.schema.ts:5` convierte `"2026-12-11"` en `2026-12-11T00:00:00Z`.
  - `src/modules/academic-periods/services/period-ies.service.ts:126` compara `referenceDate <= getEffectiveDeadline(...)`.
  - Comprobado: `new Date("2026-12-11T10:00:00-05:00") <= new Date("2026-12-11")` da `false`.
- **Impacto:**
  - Si se envía `gradeDeadline: "2026-12-11"` (formato que la API acepta), las IES no pueden cargar notas en ningún momento de ese día.
  - En hora de Bogotá, el plazo cierra el 10 de diciembre a las 19:00.
  - Hoy `canWriteGrades` no tiene consumidores fuera de las pruebas, pero el módulo de notas dependerá de él.
- **Remedio mínimo:** interpretar las fechas sin hora como fin del día en `America/Bogota` (23:59:59.999 −05:00), o exigir fecha y hora con zona en `gradeDeadline` y `newDeadline`.
- **Validación:** una prueba unitaria de `canWriteGrades` con plazo `"2026-12-11"` y hora de referencia `2026-12-11T10:00:00-05:00`, que espere `true`.

### SEC-001 [bajo] La protección CSRF usa un paquete archivado — corregido

- **Evidencia:** `package.json:56` (`csurf`); `src/app.setup.ts:114`. `npm view csurf deprecated` lo reporta archivado y sin mantenimiento.
- **Impacto:** no recibirá parches de seguridad ni compatibilidad con versiones futuras de Express.
- **Remedio mínimo:** cambiarlo por `csrf-csrf` (double-submit cookie), con la misma cookie `__Host-` y la misma cabecera `X-CSRF-Token`.
- **Validación:** las e2e de CSRF (token válido, ausente e inválido) siguen pasando.

### TOOL-001 [bajo] `npm run lint:eslint` revisa las skills instaladas — corregido

- **Evidencia:** `eslint.config.*:6` ignora solo `dist`, `coverage` y `src/generated`. Por eso `eslint .` entra en `.agents/skills/` (ignorada por git) y falla con `'dirname' is defined but never used`.
- **Impacto:** el lint local falla en cualquier equipo con skills instaladas, aunque el código del proyecto esté limpio. El CI no se ve afectado, porque ahí no existe esa carpeta.
- **Remedio mínimo:** añadir `'.agents/**'` y `'.claude/**'` a `ignores`.
- **Validación:** `npm run lint:eslint` termina con 0 problemas teniendo la skill instalada.

## Correcciones aplicadas

- **RUN-001:** `src/common/schemas/date.schema.ts` lee las fechas sin hora en -05:00. `startDate` usa el comienzo del día; `endDate`, `gradeDeadline` y `newDeadline` usan `endOfDayInputSchema` (fin del día). Pruebas: `date.schema.spec.ts` y el caso "lets the IES write grades during the whole deadline day" en `periods.spec.ts`.
- **SEC-001:** `csurf` reemplazado por `csrf-csrf` en `src/app.setup.ts`, con el token ligado a un identificador del navegador en una cookie firmada. Pruebas: `test/csrf.e2e-spec.ts` (token válido, ausente, de otro navegador y alterado). `npm audit --omit=dev` pasa de 5 a 3 avisos (2 bajos menos).
- **TOOL-001:** `.agents/**` y `.claude/**` añadidos a `ignores` en `eslint.config.mjs`.

- **ARCH-001:** tablas `ies`, `academic_periods` y `period_ies_configs` (migración `20261211180000_ies_and_academic_periods`), repositorios Prisma y `PrismaTransactionRunner` con transacciones interactivas. Prueba: `test/persistence.integration-spec.ts` en PostgreSQL real (persistencia, fila de bitácora y rollback).
- **OOP-001:** un solo puerto `AuditLogWriter` con transacción opcional, enlazado a `AuditService`. Retirados `AuditLogger`, `NoopAuditLogger` e `InMemoryTransactionRunner`.
- **Carrera en la unicidad del código:** la cubre el índice único de la base de datos, y `conflictOnDuplicate` (`src/database/unique-conflict.ts`) traduce su error `P2002` a 409 en los repositorios de IES y periodos. Prueba: dos altas simultáneas con el mismo NIT o código en PostgreSQL real; una se crea y la otra recibe 409.

## Por verificar

| Candidato                                            | Por qué no está confirmado                                                                                                                                                                                      | Siguiente comprobación                                                                                                      |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Límite de intentos en el login                       | `ThrottlerGuard` no cubre `/api/auth/*`, porque se monta directo en Express (`mount-better-auth.ts:29`). better-auth trae su propio limitador, activo por defecto solo en producción y en memoria por instancia | Leer la configuración `rateLimit` efectiva de better-auth y probar con más de N `sign-in` seguidos en un entorno de pruebas |
| Carrera en la unicidad del código de periodo         | `academic-periods.service.ts:45-48` comprueba y luego inserta con un `await` en medio; sin `UNIQUE` en BD, dos peticiones simultáneas pueden crear duplicados                                                   | Añadir `@@unique([code])` al migrar a Prisma y mapear `P2002` a 409                                                         |
| Permiso `period-closure:request` cierra directamente | `closeForIes` cierra el periodo de la IES con un permiso cuyo nombre sugiere solicitud                                                                                                                          | Contrastar con la sección 13 del diseño funcional                                                                           |
| Listas sin paginar                                   | `GET /academic-periods` y `GET /ies` devuelven todo                                                                                                                                                             | Medir el volumen esperado; con pocos cientos de filas no es un problema                                                     |
| Módulos `@Global`                                    | `PrismaModule`, `AuditModule`, `MailModule`                                                                                                                                                                     | Parecen intencionales; confirmar que ningún módulo de negocio abusa de ellos                                                |

## Prácticas sanas verificadas

- **Autorización deny-by-default:** cada ruta declara `@RequirePermission` o `@Can.Anyone()`.
- **El rol se lee siempre de la BD:** el JWT solo lleva el id de sesión (`better-auth.config.ts:78`).
- **Fuera del alcance del usuario se responde 404,** sin revelar si el registro existe (`ies.service.ts:72`).
- **Validación Zod global con esquemas estrictos:** la paginación tiene un tope de 100.
- **Endurecimiento HTTP:** Helmet, CORS sin comodín (falla al arrancar), cookies `__Host-` en producción, Swagger desactivado en producción y apagado ordenado (`enableShutdownHooks`).
- **Reglas de estructura en CI** (`scripts/check-structure.sh`): `common/` no depende de `modules/`, y los mappers no importan Nest, servicios ni repositorios.
- **Pruebas en tres capas:** unitarias (90 % de cobertura), e2e con login y JWT reales, e integración con Postgres en Testcontainers.

## Orden recomendado

1. **ARCH-001 y OOP-001 juntos:** unificar el puerto de bitácora y pasar IES y periodos a Prisma con transacciones reales. Mientras tanto, bloquear los adaptadores en memoria en producción.
2. **RUN-001,** antes de que exista el módulo de notas que consume `canWriteGrades`.
3. **Verificar el limitador de better-auth en el login.**
4. **SEC-001 y TOOL-001,** que son cambios pequeños y aislados.
