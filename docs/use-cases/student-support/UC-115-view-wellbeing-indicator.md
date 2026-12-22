# UC-115 Ver un indicador

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-115
- **Actores:** ADMIN, IES_OPERATOR
- **Permiso:** `wellbeing:view`
- **Precondiciones:** Indicador en la ficha; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** un indicador
- **When** lo consulta
- **Then** 200

### Otra ficha

- **Given** id de otra ficha
- **When** lo consulta
- **Then** 404

## Endpoints

- `GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}`

Contrato y flujos: [funcionalidad](../../features/student-support/wellbeing-indicators.md).
