# UC-033 — Cerrar periodo

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** period-closure:approve
- **Precondiciones:** Periodo OPEN.

## Escenarios

### Cierre

- **Given** un periodo OPEN
- **When** se cierra
- **Then** pasa a CLOSED y se publica el evento

### No abierto

- **Given** un periodo SCHEDULED
- **When** se cierra
- **Then** recibe 409

### Sin permiso

- **Given** un operador
- **When** lo cierra
- **Then** recibe 403

## Endpoints

- `POST /api/v1/academic-periods/{id}/close`

Detalle: [funcionalidad](../../features/institutions/academic-period-lifecycle.md).
