# Changelog — 14/12/2026

- HU-02: módulo de programas académicos en `src/modules/programs` sobre la tabla `programs` (sin migración nueva). Rutas `/api/v1/programs` con listado paginado, totales (`/kpis`), detalle, alta, edición y activación o desactivación (`/:id/status`). No hay borrado: un programa se desactiva.
- El listado, el detalle y los totales cuentan los beneficiarios de cada programa en el esquema de su IES.
- La bitácora se escribe en la misma transacción que el cambio: `AuditLogWriter.record` acepta la transacción y `PrismaTransactionRunner` la abre. `AuditService` usa el cliente de esa transacción.
- `src/database`: `PrismaTransactionRunner`, `transactionClient` y `conflictOnDuplicate` (índice único → `409`), iguales a los de la rama `feature/prisma-persistence-ies-periods`.
- `check-structure.sh` permite que los DAO importen `src/database/prisma.service.js`.
- Enum `ProgramSchedule` en `common/enums` y etiqueta `Programs` en Swagger.
- Decisiones 16 a 18 en `specs/decisions/spec-discrepancies.md`.
