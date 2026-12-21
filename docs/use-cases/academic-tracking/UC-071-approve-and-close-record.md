# UC-071 Aprobar y cerrar una ficha

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-071
- **Actores:** Administrador
- **Permisos:** `tracking-record:review`
- **Precondiciones:** Ficha `CLOSURE_REQUESTED` completa y periodo no cerrado.
- **Endpoint(s):** `POST /api/v1/tracking-records/{id}/close`
- **Funcionalidad:** [closure-workflow](../../features/academic-tracking/closure-workflow.md)

## Escenarios

### Cierre

- **Given** ficha solicitada
- **When** el administrador cierra
- **Then** 200 `CLOSED`

### Estado inválido

- **Given** ficha `OPEN`
- **When** cierra
- **Then** 409

### Sin permiso

- **Given** operador o supervisor
- **When** cierra
- **Then** 403
