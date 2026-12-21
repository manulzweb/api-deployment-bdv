# UC-037 — Solicitar cierre del periodo por IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** IES_OPERATOR
- **Permisos:** period-closure:request
- **Precondiciones:** Periodo OPEN.

## Escenarios

### Solicitud

- **Given** un operador de la IES
- **When** solicita el cierre
- **Then** recibe 200 y queda pendiente

### Repetida

- **Given** una solicitud pendiente
- **When** solicita otra vez
- **Then** recibe 409

### IES ajena

- **Given** un operador
- **When** solicita para otra IES
- **Then** recibe 404

## Endpoints

- `POST /api/v1/academic-periods/{periodId}/ies/{iesId}/request-closure`

Detalle: [funcionalidad](../../features/institutions/period-ies-closure.md).
