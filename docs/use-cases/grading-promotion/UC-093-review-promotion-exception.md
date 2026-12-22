# UC-093 — Aprobar o rechazar excepción

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-093
- **Nombre:** Aprobar o rechazar excepción
- **Actores:** Administrador
- **Permisos:** promotion:approve-exception
- **Precondiciones:** Solicitud PENDING y sin promoción.

## Escenarios

### Aprobar

- **Given** una solicitud PENDING
- **When** el administrador aprueba
- **Then** queda APPROVED

### Rechazar

- **Given** una solicitud PENDING
- **When** rechaza con motivo
- **Then** queda REJECTED

### Resuelta

- **Given** una solicitud no PENDING
- **When** la resuelve
- **Then** recibe 409

### Permiso

- **Given** un operador
- **When** aprueba
- **Then** recibe 403

## Endpoints

- `POST /api/v1/promotion-exceptions/{id}/approve`
- `POST /api/v1/promotion-exceptions/{id}/reject`

Funcionalidad: [promotion-exceptions](../../features/grading-promotion/promotion-exceptions.md)
