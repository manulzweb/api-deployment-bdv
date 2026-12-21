# UC-160 · Solicitar un informe

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: `export`
- Precondiciones: Sesión válida y CSRF.
- Funcionalidad: [Solicitud y descarga de informes](../../features/monitoring/report-exports.md)

## Escenarios

### Feliz

- **Given** filtros válidos
- **When** solicita
- **Then** 201 `PENDING` con `Location`

### Ya hay una

- **Given** una exportación activa
- **When** solicita otra
- **Then** 409 `A report is already pending.`

### Referencia inexistente

- **Given** un `periodId` desconocido
- **When** solicita
- **Then** 404

## Endpoints

- [`POST /api/v1/report-exports`](../../features/monitoring/report-exports.md#post-export)
