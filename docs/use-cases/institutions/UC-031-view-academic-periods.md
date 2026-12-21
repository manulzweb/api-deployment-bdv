# UC-031 — Consultar periodos académicos

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** cualquier autenticado
- **Precondiciones:** Sesión activa.

## Escenarios

### Vista global

- **Given** un ADMIN
- **When** consulta un periodo
- **Then** ve todo el calendario

### Vista de IES

- **Given** un operador
- **When** consulta el periodo
- **Then** ve solo los cortes de su IES

### Inexistente

- **Given** un id desconocido
- **When** lo consulta
- **Then** recibe 404

## Endpoints

- `GET /api/v1/academic-periods`
- `GET /api/v1/academic-periods/{id}`

Detalle: [funcionalidad](../../features/institutions/academic-period-query.md).
