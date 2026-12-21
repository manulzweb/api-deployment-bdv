# UC-144 · Consultar política de riesgo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, operador de BD (CLI)
- Permisos: `ies:configure`
- Precondiciones: Sesión ADMIN o acceso a la consola.
- Funcionalidad: [Políticas de riesgo](../../features/monitoring/risk-policies.md)

## Escenarios

### Feliz

- **Given** el alcance `global` o una IES
- **When** consulta
- **Then** 200 con `baseline`, `global` y `local`

### IES inexistente

- **Given** un id desconocido
- **When** consulta
- **Then** 404 `Institution not found.`

## Endpoints

- [`GET /api/v1/risk-policies/{scope}`](../../features/monitoring/risk-policies.md#get-politica)
