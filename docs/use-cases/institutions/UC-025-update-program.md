# UC-025 — Editar programa académico

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** ies:configure
- **Precondiciones:** El programa existe.

## Escenarios

### Edición

- **Given** un programa
- **When** cambia la duración con motivo
- **Then** recibe 200 y queda auditado

### Choque de clave

- **Given** otro programa con ese nombre y jornada
- **When** renombra
- **Then** recibe 409

### Cambio de IES

- **Given** un cuerpo con iesId
- **When** lo envía
- **Then** recibe 400

## Endpoints

- `PATCH /api/v1/programs/{id}`

Detalle: [funcionalidad](../../features/institutions/program-management.md).
