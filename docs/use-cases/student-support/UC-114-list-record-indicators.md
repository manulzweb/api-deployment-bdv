# UC-114 Listar indicadores de una ficha

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-114
- **Actores:** ADMIN, IES_OPERATOR
- **Permiso:** `wellbeing:view`
- **Precondiciones:** Ficha en alcance; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** una ficha
- **When** lista
- **Then** 200 ordenado por dimensión e indicador

### Estudiante

- **Given** un STUDENT
- **When** lista
- **Then** 403

### Ajena

- **Given** operador de otra IES
- **When** lista
- **Then** 404

## Endpoints

- `GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators`

Contrato y flujos: [funcionalidad](../../features/student-support/wellbeing-indicators.md).
