# UC-161 · Consultar mis informes

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: `export`
- Precondiciones: Sesión válida.
- Funcionalidad: [Solicitud y descarga de informes](../../features/monitoring/report-exports.md)

## Escenarios

### Feliz

- **Given** exportaciones propias
- **When** lista o consulta
- **Then** 200

### De otro usuario

- **Given** un id ajeno
- **When** consulta
- **Then** 404

## Endpoints

- [`GET /api/v1/report-exports`](../../features/monitoring/report-exports.md#get-exports)
- [`GET /api/v1/report-exports/{id}`](../../features/monitoring/report-exports.md#get-export)
