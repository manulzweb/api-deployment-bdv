# UC-145 · Configurar política de riesgo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, operador de BD (CLI)
- Permisos: `ies:configure`
- Precondiciones: Sesión ADMIN y CSRF, o archivo JSON para la CLI.
- Funcionalidad: [Políticas de riesgo](../../features/monitoring/risk-policies.md)

## Escenarios

### Feliz

- **Given** una política válida y motivo
- **When** la envía
- **Then** 200 `{ queued }`, auditado

### Pesos inválidos

- **Given** pesos que no suman 100
- **When** la envía
- **Then** 400

### Sin permiso

- **Given** un SUPERVISOR
- **When** la envía
- **Then** 403

## Endpoints

- [`PATCH /api/v1/risk-policies/{scope}`](../../features/monitoring/risk-policies.md#patch-politica)
