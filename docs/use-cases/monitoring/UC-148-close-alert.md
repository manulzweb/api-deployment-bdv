# UC-148 · Cerrar una alerta

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, IES_OPERATOR
- Permisos: `students:manage`
- Precondiciones: Alerta `OPEN` y CSRF.
- Funcionalidad: [Alertas y su ciclo de vida](../../features/monitoring/alerts.md)

## Escenarios

### Feliz

- **Given** una alerta abierta
- **When** envía el motivo
- **Then** 200 `CLOSED`, con historial y auditoría

### Ya cerrada

- **Given** una alerta `CLOSED`
- **When** intenta cerrarla
- **Then** 409 `The alert is already closed.`

### Sin motivo

- **Given** cuerpo vacío
- **When** envía
- **Then** 400

## Endpoints

- [`POST /api/v1/alerts/{id}/close`](../../features/monitoring/alerts.md#post-close)
