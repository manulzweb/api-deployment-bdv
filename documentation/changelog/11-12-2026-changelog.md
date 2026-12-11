# Changelog — 11/12/2026

- Integradas en una rama las historias HU-01, HU-05, HU-06, HU-23 y HU-24.
- Validación unificada con Zod (`StandardSchemaValidationPipe`); retirados `class-validator` y `class-transformer`.
- IES, periodos y beneficiarios exigen sesión y permisos; rutas bajo `/api/v1` y Swagger en `/api/docs`.
- `AcademicPeriodsService` dividido en servicios de alta y edición, ciclo de vida y excepciones por IES, con reglas de calendario puras.
- Puertos compartidos (`TransactionRunner`, `AuditLogger`, `EventPublisher`) en `src/common`.
- HU-24: recuperación de contraseña con Zod y sin estado global; bitácora con el usuario de la sesión, interceptor dividido y trigger de solo inserción dentro de la migración. Retirados el modelo `AppUser`, la extensión de borrado lógico sin modelos y la segunda configuración de Prisma.
