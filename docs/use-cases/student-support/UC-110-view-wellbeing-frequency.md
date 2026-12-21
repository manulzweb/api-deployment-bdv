# UC-110 Consultar frecuencia de bienestar

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-110
- **Actores:** ADMIN, IES_OPERATOR
- **Permiso:** `wellbeing:view`
- **Precondiciones:** Ficha en alcance; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** una ficha en alcance
- **When** consulta
- **Then** 200 con months y cycle

### Ajena

- **Given** un operador de otra IES
- **When** consulta
- **Then** 404

## Endpoints

- `GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency`

Contrato y flujos: [funcionalidad](../../features/student-support/wellbeing-frequency.md).
