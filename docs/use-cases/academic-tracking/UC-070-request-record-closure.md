# UC-070 Solicitar el cierre de una ficha

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-070
- **Actores:** Operador IES
- **Permisos:** `tracking-record:create`
- **Precondiciones:** Ficha `OPEN` o `CORRECTION_PENDING` y periodo escribible.
- **Endpoint(s):** `POST /api/v1/tracking-records/{id}/request-closure`
- **Funcionalidad:** [closure-workflow](../../features/academic-tracking/closure-workflow.md)

## Escenarios

### Solicitud

- **Given** ficha completa
- **When** solicita cierre
- **Then** 200 `CLOSURE_REQUESTED`

### Pendientes

- **Given** falta un componente o el inglés
- **When** solicita
- **Then** 409

### Sin observaciones

- **Given** ficha reprobada sin observaciones
- **When** solicita
- **Then** 400
