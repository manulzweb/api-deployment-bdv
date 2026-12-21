# UC-111 Configurar frecuencia de bienestar

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-111
- **Actores:** ADMIN
- **Permiso:** `ies:configure`
- **Precondiciones:** Ficha editable sin indicadores; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** una ficha sin indicadores
- **When** fija 2 meses con motivo
- **Then** 200 y se audita

### Congelada

- **Given** una ficha con indicadores
- **When** cambia el intervalo
- **Then** 409

### Valor inválido

- **Given** months 0
- **When** envía
- **Then** 400

## Endpoints

- `PATCH /api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency`

Contrato y flujos: [funcionalidad](../../features/student-support/wellbeing-frequency.md).
