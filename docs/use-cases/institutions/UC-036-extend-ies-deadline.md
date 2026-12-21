# UC-036 — Prorrogar plazo de notas de una IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** ies:configure
- **Precondiciones:** Periodo no CLOSED e IES sin cierre.

## Escenarios

### Prórroga

- **Given** un periodo abierto
- **When** el ADMIN fija una fecha posterior con motivo
- **Then** recibe 200

### Fecha no posterior

- **Given** una fecha igual al plazo
- **When** la envía
- **Then** recibe 400

### Cerrado

- **Given** un periodo CLOSED
- **When** prorroga
- **Then** recibe 409

## Endpoints

- `POST /api/v1/academic-periods/{periodId}/ies/{iesId}/extend-deadline`

Detalle: [funcionalidad](../../features/institutions/period-deadline-extension.md).
