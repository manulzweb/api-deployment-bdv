# Plan de IES

## Componentes

- `IesController`, `IesService`, `IesModule`.
- `IesDao` (abstracta) e `InMemoryIesDao`.
- `IesMapper` (entidad → `IesResponseDto`).
- Esquemas `create-ies`, `update-ies`, `ies-query`, `ies-response`.
- `GradingModelAvailability` (puerto hacia el módulo de modelos de calificación).

## Pasos

1. Esquemas Zod con normalización del NIT.
2. DAO Prisma con búsqueda por NIT; en memoria solo para las pruebas (`test/support`).
3. Servicio con alcance, unicidad y regla de activación.
4. Manejador de `grading-model.published`.
5. Controlador documentado.
6. Pruebas unitarias y e2e.
7. Tabla `ies` y DAO Prisma (pendiente).
