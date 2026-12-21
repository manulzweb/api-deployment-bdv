# UC-096 — Consultar plan de mejora

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-096
- **Nombre:** Consultar plan de mejora
- **Actores:** Administrador, Supervisor, Operador IES, Estudiante titular
- **Permisos:** reports:view
- **Precondiciones:** Promoción NOT_PROMOTED visible.

## Escenarios

### Lectura

- **Given** una no promoción
- **When** se consulta el plan
- **Then** recibe 200 con la tarea

### Sin plan

- **Given** una promoción exitosa
- **When** se consulta
- **Then** recibe 404

## Endpoints

- `GET /api/v1/promotions/{id}/improvement-plan`

Funcionalidad: [improvement-plan](../../features/grading-promotion/improvement-plan.md)
