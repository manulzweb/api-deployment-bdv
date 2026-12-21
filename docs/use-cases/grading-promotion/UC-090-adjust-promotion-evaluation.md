# UC-090 — Ajustar clasificación manualmente

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-090
- **Nombre:** Ajustar clasificación manualmente
- **Actores:** Administrador, Operador IES
- **Permisos:** promotion:run
- **Precondiciones:** Sin promoción ejecutada.

## Escenarios

### Ajuste

- **Given** una evaluación REQUIRES_DECISION
- **When** se ajusta con motivo
- **Then** cambia la clasificación efectiva

### No elegible

- **Given** una evaluación calculada NOT_ELIGIBLE
- **When** se pide ELIGIBLE
- **Then** recibe 409

### Sin motivo

- **Given** una evaluación
- **When** se ajusta sin reason
- **Then** recibe 400

## Endpoints

- `PATCH /api/v1/promotion-evaluations/{id}/adjustment`

Funcionalidad: [promotion-evaluation](../../features/grading-promotion/promotion-evaluation.md)
