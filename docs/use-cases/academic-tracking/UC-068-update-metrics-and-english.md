# UC-068 Actualizar métricas e inglés

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-068
- **Actores:** Operador IES
- **Permisos:** `tracking-record:create`
- **Precondiciones:** Ficha editable, periodo escribible y métricas habilitadas.
- **Endpoint(s):** `PATCH /api/v1/tracking-records/{id}/metrics`
- **Funcionalidad:** [metrics-english](../../features/academic-tracking/metrics-english.md)

## Escenarios

### Actualización

- **Given** modelo que sigue asistencia
- **When** envía asistencia
- **Then** 200 y estado recalculado

### Métrica no seguida

- **Given** modelo sin méritos
- **When** envía méritos
- **Then** 400

### Ficha en revisión

- **Given** `CLOSURE_REQUESTED`
- **When** edita
- **Then** 409
