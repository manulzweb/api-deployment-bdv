# Changelog — 10/12/2026

- Thu-10/12/2026-09:03 : [HU-01] Implementado `IesModule` (`src/ies/`), controlador REST `POST/GET/PATCH /api/ies`, DTOs con documentación Swagger en `/api/docs` (`src/main.ts`), puertos desacoplados (`IesRepositoryPort`, `TransactionRunnerPort`, `IesAuditLoggerPort`, `GradingModelAvailabilityPort`), validación defensiva (`src/ies/ies.validation.ts`), pruebas unitarias (`src/ies/ies.service.spec.ts`), pruebas E2E (`test/ies.e2e-spec.ts`), documentación en `docs/hu-01-ies.md` y `docs/adr/ADR-001-ies-ports-and-deferred-validation.md`.
- Thu-10/12/2026-11:09 : [HU-01] Ajustadas anotaciones Swagger (`type: String`, `nullable: true`) en `CreateIesDto` y `UpdateIesDto` para reflejar correctamente el esquema OpenAPI en `/api/docs`.
