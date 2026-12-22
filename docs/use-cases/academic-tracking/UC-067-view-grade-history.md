# UC-067 Consultar el historial de una nota

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-067
- **Actores:** Administrador, Supervisor, Operador IES, Estudiante
- **Permisos:** `tracking-record:create | tracking-record:review | reports:view`
- **Precondiciones:** Nota perteneciente a una ficha del alcance.
- **Endpoint(s):** `GET /api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}/history`
- **Funcionalidad:** [cutoff-correction-history](../../features/academic-tracking/cutoff-correction-history.md)

## Escenarios

### Historial

- **Given** nota corregida
- **When** consulta
- **Then** 200 con entradas cronológicas

### Nota ajena

- **Given** `cutoffId` de otra ficha
- **When** consulta
- **Then** 404
