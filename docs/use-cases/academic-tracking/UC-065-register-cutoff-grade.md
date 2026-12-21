# UC-065 Registrar o enviar nota de corte

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-065
- **Actores:** Operador IES
- **Permisos:** `tracking-record:create`
- **Precondiciones:** Ficha editable y periodo escribible.
- **Endpoint(s):** `POST /api/v1/tracking-records/{id}/cutoff-grades`
- **Funcionalidad:** [cutoff-grades](../../features/academic-tracking/cutoff-grades.md)

## Escenarios

### Envío

- **Given** corte anterior enviado
- **When** envía nota válida con `submit=true`
- **Then** 200, ficha recalculada

### Borrador

- **Given** ficha editable
- **When** guarda con `submit=false`
- **Then** 200 sin efecto en el cálculo

### Riesgo sin observaciones

- **Given** la nota deja la ficha en riesgo
- **When** envía sin observaciones
- **Then** 400

### Ya enviada o corte saltado

- **Given** estado incompatible
- **When** envía
- **Then** 409
