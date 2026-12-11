# HU-01: Administración de Instituciones de Educación Superior (IES)

## Alcance implementado

Alineado con `HU-BE-02.1` del Backlog de Backend y el Flujo `F1` (paso 1) + secciones `10`, `11` y `12` del Diseño Funcional v1.0.

### Endpoints expuestos (`src/ies/ies.controller.ts`)

- `POST /api/ies`: Registra una IES en estado inicial automático `BORRADOR`, valida unicidad de `nit` (`409 Conflict` si ya existe) y registra en bitácora.
- `GET /api/ies`: Lista las IES registradas (filtros opcionales `estado`, `search`). Si el actor es `OPERADOR_IES`, restringe estrictamente a su propia `iesId`.
- `GET /api/ies/:id`: Consulta una IES por ID (`404 Not Found` si no existe; `403 Forbidden` si `OPERADOR_IES` intenta consultar otra IES).
- `PATCH /api/ies/:id`: Actualiza `nombre`, `nit` (validando unicidad `409`), `datosContacto` o `estado`. Bloquea pasar manualmente a `ACTIVA` si no posee al menos un modelo de calificación en estado `PUBLICADO` (`409 Conflict`). Solo lectura para `OPERADOR_IES`.
- **Evento interno `grading-model.published`:** `IesService.handleGradingModelPublished` transiciona de forma idempotente la IES de `BORRADOR` a `ACTIVA` y registra en bitácora.
- **Swagger:** Habilitado en `/api/docs` con soporte Bearer Auth (`src/main.ts`) y DTOs decorados (`src/ies/dto/*`).

## Pendiente por conectar cuando existan los módulos transversales

1. **`schema.prisma` + `DatabaseModule`:** Reemplazar `InMemoryIesRepository` y `NoopTransactionRunner` por implementaciones Prisma sobre la tabla `ies` y `prisma.$transaction`.
2. **Bitácora (`AuditService`):** Conectar `IES_AUDIT_LOGGER` a `AuditService` cuando esté integrado el módulo `audit`.
3. **Modelos de calificación (`GradingModelsService`):** Conectar `GRADING_MODEL_AVAILABILITY` para verificar modelos en estado `PUBLICADO` y suscribir `handleGradingModelPublished` al bus de eventos (`@nestjs/event-emitter` o equivalente) para `grading-model.published`.
4. **Better Auth + Guards (`RolesGuard`, `IesScopeGuard`):** Decorar endpoints con `@Roles(...)` y `@UseGuards(...)` cuando estén listos `hu-23` y `hu-21`.
5. **Librería de validación de DTOs:** Agregar schemas (`zod` o `class-validator`) en los DTOs una vez se defina el estándar del equipo.
