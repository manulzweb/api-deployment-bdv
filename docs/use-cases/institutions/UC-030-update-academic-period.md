# UC-030 — Editar periodo académico

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** ies:configure
- **Precondiciones:** El periodo existe.

## Escenarios

### Edición

- **Given** un periodo no cerrado
- **When** cambia una fecha coherente
- **Then** recibe 200

### Periodo cerrado

- **Given** un periodo CLOSED
- **When** cambia una fecha
- **Then** recibe 409

### Ventana respondida

- **Given** una ventana con autorreportes
- **When** la renombra
- **Then** recibe 409

## Endpoints

- `PATCH /api/v1/academic-periods/{id}`

Detalle: [funcionalidad](../../features/institutions/academic-period-management.md).
