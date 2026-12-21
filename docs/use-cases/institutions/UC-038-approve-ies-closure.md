# UC-038 — Aprobar cierre por IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** period-closure:approve
- **Precondiciones:** Solicitud pendiente y periodo OPEN.

## Escenarios

### Aprobación

- **Given** una solicitud pendiente
- **When** el ADMIN aprueba
- **Then** la IES queda cerrada y se publica el evento

### Sin solicitud

- **Given** ninguna solicitud
- **When** aprueba
- **Then** recibe 409

### Sin permiso

- **Given** un operador
- **When** aprueba
- **Then** recibe 403

## Endpoints

- `POST /api/v1/academic-periods/{periodId}/ies/{iesId}/close`

Detalle: [funcionalidad](../../features/institutions/period-ies-closure.md).
