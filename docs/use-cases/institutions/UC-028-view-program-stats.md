# UC-028 — Consultar totales de programas

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** cualquier autenticado
- **Precondiciones:** Sesión activa.

## Escenarios

### Totales

- **Given** un ADMIN
- **When** pide las estadísticas
- **Then** recibe total, activos, inactivos y beneficiarios

### Estudiante

- **Given** un STUDENT
- **When** las pide
- **Then** recibe ceros

### Query desconocida

- **Given** un parámetro no declarado
- **When** lo envía
- **Then** recibe 400

## Endpoints

- `GET /api/v1/program-stats`

Detalle: [funcionalidad](../../features/institutions/program-query.md).
