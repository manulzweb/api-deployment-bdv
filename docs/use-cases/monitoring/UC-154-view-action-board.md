# UC-154 · Consultar el tablero de acciones

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: `students:view`
- Precondiciones: Sesión válida.
- Funcionalidad: [Acciones sobre alertas](../../features/monitoring/alert-actions.md)

## Escenarios

### Feliz

- **Given** acciones abiertas
- **When** consulta con `overdue=true`
- **Then** 200 solo vencidas de su alcance, por fecha límite

### IES ajena

- **Given** un operador
- **When** filtra por otra IES
- **Then** 404

## Endpoints

- [`GET /api/v1/alert-actions`](../../features/monitoring/alert-actions.md#get-tablero)
