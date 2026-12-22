# UC-151 · Listar acciones de una alerta

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: `students:view`
- Precondiciones: La alerta existe.
- Funcionalidad: [Acciones sobre alertas](../../features/monitoring/alert-actions.md)

## Escenarios

### Feliz

- **Given** una alerta de su alcance
- **When** lista
- **Then** 200 paginado, más antiguas primero

### Ajena

- **Given** una alerta de otra IES
- **When** lista
- **Then** 404

## Endpoints

- [`GET /api/v1/alerts/{id}/actions`](../../features/monitoring/alert-actions.md#get-acciones)
