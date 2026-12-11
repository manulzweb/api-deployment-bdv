# Changelog — 11/12/2026

- Integradas en una rama las historias HU-01, HU-05, HU-06, HU-23 y HU-24.
- Validación unificada con Zod (`StandardSchemaValidationPipe`); retirados `class-validator` y `class-transformer`.
- IES, periodos y beneficiarios exigen sesión y permisos; rutas bajo `/api/v1` y Swagger en `/api/docs`.
- `AcademicPeriodsService` dividido en servicios de alta y edición, ciclo de vida y excepciones por IES, con reglas de calendario puras.
- Puertos compartidos (`TransactionRunner`, `AuditLogger`, `EventPublisher`) en `src/common`.
- HU-24: recuperación de contraseña con Zod y sin estado global; bitácora con el usuario de la sesión, interceptor dividido y trigger de solo inserción dentro de la migración. Retirados el modelo `AppUser`, la extensión de borrado lógico sin modelos y la segunda configuración de Prisma.
- Código en inglés: identificadores, campos de la API, mensajes de error, textos de Swagger, comentarios y correo de recuperación. La documentación sigue en español.
- Rutas nuevas: `/api/v1/academic-periods` con `/open`, `/close`, `/reopen` y `/:periodId/ies/:iesId/extend-deadline`.
- Roles y permisos en inglés (`IES_OPERATOR`, `STUDENT`, `ies:configure`, `audit-log:view`...); la migración `20261211120000_english_roles` renombra `estudianteId` a `studentId` y convierte los roles guardados.
- Estructura de fleet-core-api: módulos en `src/modules/`, Prisma en `src/database/`, configuración en `src/config/`, `scripts/check-structure.sh` en CI y especificación del proyecto en `specs/`.
- `src/common` organizado por tipo como en fleet-core-api: `decorators/`, `dto/`, `entities/`, `enums/`, `guards/`, `interceptors/`, `ports/`, `schemas/` y `utils/`. El interceptor de la bitácora pasa a `common/` y escribe por el puerto `AuditLogWriter`; `check-structure.sh` impide que `common/` dependa de los módulos.
- Mappers como en fleet-core-api: `IesMapper`, `PeriodMapper` y `AuditLogMapper` convierten las entidades en DTO de respuesta; los controladores responden con ellos y `check-structure.sh` exige que sean funciones puras.
- Auditoría con la skill `nestjs-code-audit` en `documentation/audits/11-12-2026-nestjs-code-audit.md`. Corregidos:
  - RUN-001: una fecha sin hora se interpreta en hora de Colombia; `endDate`, `gradeDeadline` y `newDeadline` incluyen el día completo.
  - SEC-001: `csurf` (archivado) reemplazado por `csrf-csrf`, con pruebas e2e del token.
  - TOOL-001: ESLint ignora las skills instaladas en `.agents/` y `.claude/`.
