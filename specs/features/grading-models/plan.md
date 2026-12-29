# Plan de modelos de calificación

## Componentes

- `GradingModelsController` (plantillas, catálogo y versiones) y `GradingModelAssignmentsController` (asignaciones por IES).
- `GradingModelsService` (plantillas, alta, consultas y edición de borradores).
- `GradingModelPublicationService` (publicación).
- `GradingModelAssignmentsService` (vigencia por IES y programa, activación de la IES y evento `grading-model.assigned`).
- `rules/version-content.rules.ts` (reglas puras de borrador y publicación) y `rules/grading-model-templates.ts`.
- DAO `GradingModelDao`, `GradingModelAssignmentDao` y `ClosedPeriodDao` con implementación Prisma; las de memoria viven en `test/support/`.
- `AssignedGradingModelAvailability`: implementa el puerto `GradingModelAvailability` (`common/ports`), que usa IES.
- `GradingModelMapper`.

## Integración con IES

`GradingModelsModule` es global solo para que `IesModule` reciba `GradingModelAvailability` sin importarlo (lo contrario crearía un ciclo). Si el módulo no está cargado, IES sigue con `PendingGradingModelAvailability`.

## Pasos

1. Enums en `common/enums` y esquemas Zod.
2. Reglas puras y plantillas.
3. DAO Prisma (y en memoria para las pruebas).
4. Servicios, bitácora y evento.
5. Controladores documentados.
6. Pruebas unitarias, e2e y de integración con PostgreSQL.
