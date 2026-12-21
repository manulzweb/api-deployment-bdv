# UC-147 · Consultar historial de una alerta

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: `students:view`
- Precondiciones: La alerta existe.
- Funcionalidad: [Alertas y su ciclo de vida](../../features/monitoring/alerts.md)

## Escenarios

### Feliz

- **Given** una alerta de su alcance
- **When** consulta el historial
- **Then** 200 paginado, más antiguo primero

### No existe o ajena

- **Given** un id desconocido o de otra IES
- **When** consulta
- **Then** 404

## Endpoints

- [`GET /api/v1/alerts/{id}/history`](../../features/monitoring/alerts.md#get-history)
