# UC-146 · Listar alertas

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: `students:view`
- Precondiciones: Sesión válida.
- Funcionalidad: [Alertas y su ciclo de vida](../../features/monitoring/alerts.md)

## Escenarios

### Feliz

- **Given** alertas abiertas
- **When** lista
- **Then** 200 paginado, más antiguas primero, solo de su alcance

### IES ajena

- **Given** un operador
- **When** filtra por otra IES
- **Then** 404

## Endpoints

- [`GET /api/v1/alerts`](../../features/monitoring/alerts.md#get-alerts)
