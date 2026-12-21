# UC-072 Devolver una ficha para corrección

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-072
- **Actores:** Administrador
- **Permisos:** `tracking-record:review`
- **Precondiciones:** Ficha `CLOSURE_REQUESTED` o `CLOSED` y periodo no cerrado.
- **Endpoint(s):** `POST /api/v1/tracking-records/{id}/return-for-correction`
- **Funcionalidad:** [closure-workflow](../../features/academic-tracking/closure-workflow.md)

## Escenarios

### Devolución

- **Given** ficha solicitada o cerrada
- **When** devuelve con motivo
- **Then** 200 `CORRECTION_PENDING`

### Sin motivo

- **Given** motivo vacío
- **When** devuelve
- **Then** 400

### Periodo cerrado

- **Given** periodo `CLOSED`
- **When** devuelve
- **Then** 409
