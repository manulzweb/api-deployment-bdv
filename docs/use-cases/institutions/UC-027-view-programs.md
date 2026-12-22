# UC-027 — Consultar programas

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** cualquier autenticado
- **Precondiciones:** Sesión activa.

## Escenarios

### Selector

- **Given** un iesId y active=true
- **When** se listan programas
- **Then** se devuelven los activos de esa IES

### Otra IES

- **Given** un operador filtra otra IES
- **When** lista
- **Then** recibe una página vacía

### Detalle ajeno

- **Given** un operador
- **When** pide un programa de otra IES
- **Then** recibe 404

## Endpoints

- `GET /api/v1/programs`
- `GET /api/v1/programs/{id}`

Detalle: [funcionalidad](../../features/institutions/program-query.md).
