# UC-066 Corregir una nota enviada

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-066
- **Actores:** Operador IES
- **Permisos:** `tracking-record:create`
- **Precondiciones:** Nota `SUBMITTED`, ficha editable y periodo escribible.
- **Endpoint(s):** `PATCH /api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}`
- **Funcionalidad:** [cutoff-correction-history](../../features/academic-tracking/cutoff-correction-history.md)

## Escenarios

### Corrección

- **Given** nota enviada
- **When** envía valor y motivo nuevo
- **Then** 200, recálculo y auditoría

### Motivo repetido

- **Given** mismo motivo anterior
- **When** corrige
- **Then** 409

### Borrador

- **Given** nota `DRAFT`
- **When** corrige
- **Then** 409
