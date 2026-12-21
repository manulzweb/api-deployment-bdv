# UC-032 — Abrir periodo

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** ies:configure
- **Precondiciones:** Periodo SCHEDULED.

## Escenarios

### Apertura

- **Given** un periodo SCHEDULED
- **When** se abre
- **Then** pasa a OPEN y se publica el evento

### Estado erróneo

- **Given** un periodo OPEN
- **When** se abre
- **Then** recibe 409

### Sin permiso

- **Given** un operador
- **When** lo abre
- **Then** recibe 403

## Endpoints

- `POST /api/v1/academic-periods/{id}/open`

Detalle: [funcionalidad](../../features/institutions/academic-period-lifecycle.md).
