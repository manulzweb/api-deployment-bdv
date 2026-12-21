# UC-159 · Consultar la analítica del tablero

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Cualquier usuario autenticado
- Permisos: ninguno (proceso interno o cualquier autenticado)
- Precondiciones: Sesión válida.
- Funcionalidad: [Analítica del tablero](../../features/monitoring/dashboard-analytics.md)

## Escenarios

### Feliz

- **Given** datos en su alcance
- **When** consulta con filtros
- **Then** 200 con agregados

### IES ajena

- **Given** operador o estudiante
- **When** pide otra IES
- **Then** 404

## Endpoints

- [`GET /api/v1/dashboard/analytics`](../../features/monitoring/dashboard-analytics.md#get-analytics)
