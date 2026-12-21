# UC-112 Registrar indicador de bienestar

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-112
- **Actores:** IES_OPERATOR
- **Permiso:** `wellbeing:record`
- **Precondiciones:** Ficha editable y periodo abierto; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** un indicador sin registrar en el ciclo
- **When** el operador lo registra
- **Then** 201, auditado sin observación

### Duplicado

- **Given** ya registrado
- **When** lo repite
- **Then** 409

### Periodo cerrado

- **Given** periodo cerrado para la IES
- **When** registra
- **Then** 409

### Otra IES

- **Given** operador ajeno
- **When** registra
- **Then** 404

## Endpoints

- `POST /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators`

Contrato y flujos: [funcionalidad](../../features/student-support/wellbeing-indicators.md).
