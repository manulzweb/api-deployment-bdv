# UC-116 Consultar historial de bienestar

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-116
- **Actores:** ADMIN, IES_OPERATOR
- **Permiso:** `wellbeing:view`
- **Precondiciones:** Becario en alcance; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** un becario
- **When** filtra por periodo y dimensión
- **Then** 200 más reciente primero

### Rango inválido

- **Given** from posterior a to
- **When** consulta
- **Then** 400

### Ajeno

- **Given** operador de otra IES
- **When** consulta
- **Then** 404

## Endpoints

- `GET /api/v1/beneficiaries/{beneficiaryId}/wellbeing-indicators`

Contrato y flujos: [funcionalidad](../../features/student-support/wellbeing-indicators.md).
