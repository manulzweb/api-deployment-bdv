# UC-039 — Rechazar cierre por IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** period-closure:approve
- **Precondiciones:** Solicitud pendiente.

## Escenarios

### Rechazo

- **Given** una solicitud pendiente
- **When** el ADMIN rechaza con motivo
- **Then** se borra la solicitud y se puede volver a pedir

### Sin motivo

- **Given** cuerpo vacío
- **When** rechaza
- **Then** recibe 400

### Ya cerrada

- **Given** una IES cerrada
- **When** rechaza
- **Then** recibe 409

## Endpoints

- `POST /api/v1/academic-periods/{periodId}/ies/{iesId}/reject-closure`

Detalle: [funcionalidad](../../features/institutions/period-ies-closure.md).
