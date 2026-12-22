# UC-087 — Consultar asignaciones de una IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-087
- **Nombre:** Consultar asignaciones de una IES
- **Actores:** Administrador, Supervisor, Operador IES
- **Permisos:** cualquier autenticado con alcance sobre la IES
- **Precondiciones:** IES visible.

## Escenarios

### Consulta

- **Given** un operador en su IES
- **When** lista las asignaciones
- **Then** recibe las más recientes primero

### Otra IES

- **Given** un operador
- **When** consulta otra IES
- **Then** recibe 404

## Endpoints

- `GET /api/v1/ies/{iesId}/grading-model-assignments`
- `GET /api/v1/ies/{iesId}/grading-model-assignments/{id}`

Funcionalidad: [grading-model-assignment](../../features/grading-promotion/grading-model-assignment.md)
