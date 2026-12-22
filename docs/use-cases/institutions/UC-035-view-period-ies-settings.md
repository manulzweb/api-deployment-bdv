# UC-035 — Consultar configuración por IES de un periodo

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** cualquier autenticado
- **Precondiciones:** El periodo existe.

## Escenarios

### Pendientes

- **Given** solicitudes de cierre
- **When** el ADMIN filtra pendingClosure=true
- **Then** ve las pendientes

### Alcance

- **Given** un operador
- **When** consulta otra IES
- **Then** recibe 404

### Sin configuración

- **Given** una IES sin fila
- **When** se consulta
- **Then** recibe 404

## Endpoints

- `GET /api/v1/academic-periods/{periodId}/ies`
- `GET /api/v1/academic-periods/{periodId}/ies/{iesId}`

Detalle: [funcionalidad](../../features/institutions/academic-period-query.md).
