# UC-082 — Consultar catálogo de modelos y versiones

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-082
- **Nombre:** Consultar catálogo de modelos y versiones
- **Actores:** Cualquier usuario autenticado
- **Permisos:** cualquier autenticado
- **Precondiciones:** Sesión válida.

## Escenarios

### Consulta

- **Given** un usuario autenticado
- **When** lista o abre un modelo o versión
- **Then** recibe 200

### Inexistente

- **Given** un id desconocido
- **When** lo consulta
- **Then** recibe 404

## Endpoints

- `GET /api/v1/grading-models`
- `GET /api/v1/grading-models/{id}`
- `GET /api/v1/grading-model-versions/{id}`

Funcionalidad: [grading-model-catalog](../../features/grading-promotion/grading-model-catalog.md)
