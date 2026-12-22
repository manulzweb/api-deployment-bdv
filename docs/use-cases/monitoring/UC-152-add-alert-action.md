# UC-152 · Registrar una acción de seguimiento

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, IES_OPERATOR
- Permisos: `students:manage`
- Precondiciones: Alerta `OPEN` y CSRF.
- Funcionalidad: [Acciones sobre alertas](../../features/monitoring/alert-actions.md)

## Escenarios

### Feliz

- **Given** una alerta abierta
- **When** envía la descripción
- **Then** 201 con la acción, auditada

### Alerta cerrada

- **Given** una alerta `CLOSED`
- **When** envía
- **Then** 409

### Responsable inválido

- **Given** un usuario de otra IES
- **When** lo asigna
- **Then** 400

## Endpoints

- [`POST /api/v1/alerts/{id}/actions`](../../features/monitoring/alert-actions.md#post-accion)
