# UC-026 — Activar o desactivar programa

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** ies:configure
- **Precondiciones:** El programa existe.

## Escenarios

### Desactivar

- **Given** un programa activo
- **When** envía active=false
- **Then** recibe 200 y conserva el conteo de beneficiarios

### Mismo estado

- **Given** un programa activo
- **When** envía active=true
- **Then** recibe 409

### Inexistente

- **Given** un id desconocido
- **When** cambia el estado
- **Then** recibe 404

## Endpoints

- `PATCH /api/v1/programs/{id}/status`

Detalle: [funcionalidad](../../features/institutions/program-management.md).
