# UC-113 Corregir indicador de bienestar

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-113
- **Actores:** IES_OPERATOR
- **Permiso:** `wellbeing:record`
- **Precondiciones:** Indicador con escala en ficha editable; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** un indicador existente
- **When** cambia escala y valor
- **Then** 200 y se audita el valor anterior

### Sin escala

- **Given** una fila antigua
- **When** la corrige
- **Then** 409

### Motivo libre

- **Given** una corrección
- **When** envía texto como reason
- **Then** 400

## Endpoints

- `PATCH /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}`

Contrato y flujos: [funcionalidad](../../features/student-support/wellbeing-indicators.md).
