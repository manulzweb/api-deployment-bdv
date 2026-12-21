# UC-080 — Consultar plantillas de modelos

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-080
- **Nombre:** Consultar plantillas de modelos
- **Actores:** Administrador, Operador IES
- **Permisos:** grading-model:configure
- **Precondiciones:** Sesión válida.

## Escenarios

### Plantillas

- **Given** un usuario con `grading-model:configure`
- **When** consulta las plantillas
- **Then** recibe M1, M2, M3, M4 y AVERAGE paginadas

### Sin permiso

- **Given** un estudiante
- **When** consulta las plantillas
- **Then** recibe 403

## Endpoints

- `GET /api/v1/grading-model-templates`

Funcionalidad: [grading-model-catalog](../../features/grading-promotion/grading-model-catalog.md)
