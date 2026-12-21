# UC-162 · Descargar un informe

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: `export`
- Precondiciones: Exportación propia `READY`.
- Funcionalidad: [Solicitud y descarga de informes](../../features/monitoring/report-exports.md)

## Escenarios

### Feliz

- **Given** terminada hace menos de 24 h
- **When** descarga
- **Then** 200 XLSX

### No disponible

- **Given** pendiente, fallida o vencida
- **When** descarga
- **Then** 409 `Report unavailable.`

## Endpoints

- [`GET /api/v1/report-exports/{id}/file`](../../features/monitoring/report-exports.md#get-file)
