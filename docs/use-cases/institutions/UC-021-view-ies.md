# UC-021 — Consultar IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** cualquier autenticado
- **Precondiciones:** Sesión activa.

## Escenarios

### Listado

- **Given** un operador de una IES
- **When** lista las IES
- **Then** recibe solo la suya

### Fuera de alcance

- **Given** un operador
- **When** consulta otra IES
- **Then** recibe 404

### Filtro inválido

- **Given** un usuario
- **When** usa un status desconocido
- **Then** recibe 400

## Endpoints

- `GET /api/v1/ies`
- `GET /api/v1/ies/{id}`

Detalle: [funcionalidad](../../features/institutions/ies-query.md).
