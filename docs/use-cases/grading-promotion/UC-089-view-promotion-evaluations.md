# UC-089 — Consultar evaluaciones de promoción

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-089
- **Nombre:** Consultar evaluaciones de promoción
- **Actores:** Administrador, Supervisor, Operador IES
- **Permisos:** promotion:run, promotion:approve-exception o reports:view
- **Precondiciones:** Sesión válida.

## Escenarios

### Lista

- **Given** evaluaciones guardadas
- **When** un usuario de gestión las filtra
- **Then** recibe solo las de su alcance

### Estudiante

- **Given** un estudiante
- **When** lista o abre
- **Then** recibe lista vacía o 404

## Endpoints

- `GET /api/v1/promotion-evaluations`
- `GET /api/v1/promotion-evaluations/{id}`

Funcionalidad: [promotion-evaluation](../../features/grading-promotion/promotion-evaluation.md)
