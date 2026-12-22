# UC-153 · Actualizar o completar una acción

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, IES_OPERATOR
- Permisos: `students:manage`
- Precondiciones: La acción pertenece a la alerta.
- Funcionalidad: [Acciones sobre alertas](../../features/monitoring/alert-actions.md)

## Escenarios

### Feliz

- **Given** una acción `OPEN`
- **When** envía `status: CLOSED`
- **Then** 200 con `completedAt`

### No existe

- **Given** un actionId ajeno a la alerta
- **When** actualiza
- **Then** 404 `Alert action not found.`

### Cuerpo vacío

- **Given** `{}`
- **When** envía
- **Then** 400

## Endpoints

- [`PATCH /api/v1/alerts/{id}/actions/{actionId}`](../../features/monitoring/alert-actions.md#patch-accion)
