# UC-034 — Reabrir periodo

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** period:reopen
- **Precondiciones:** Periodo CLOSED.

## Escenarios

### Reapertura

- **Given** un periodo CLOSED, motivo y plazo futuro
- **When** se reabre
- **Then** pasa a OPEN y se audita PERIOD_REOPEN

### Plazo pasado

- **Given** gradeDeadline pasado
- **When** se reabre
- **Then** recibe 400

### Sin motivo

- **Given** cuerpo sin reason
- **When** se reabre
- **Then** recibe 400

## Endpoints

- `POST /api/v1/academic-periods/{id}/reopen`

Detalle: [funcionalidad](../../features/institutions/academic-period-lifecycle.md).
