# UC-095 — Consultar historial de promociones

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-095
- **Nombre:** Consultar historial de promociones
- **Actores:** Administrador, Supervisor, Operador IES, Estudiante
- **Permisos:** promotion:run, promotion:approve-exception o reports:view
- **Precondiciones:** Sesión válida.

## Escenarios

### Propias

- **Given** un estudiante
- **When** lista promociones
- **Then** solo ve las suyas

### Ajena

- **Given** una promoción fuera de alcance
- **When** se abre
- **Then** recibe 404

## Endpoints

- `GET /api/v1/promotions`
- `GET /api/v1/promotions/{id}`

Funcionalidad: [promotion-execution](../../features/grading-promotion/promotion-execution.md)
