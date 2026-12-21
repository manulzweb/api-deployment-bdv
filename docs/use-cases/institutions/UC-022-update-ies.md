# UC-022 — Actualizar datos y estado de IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** ies:configure
- **Precondiciones:** La IES existe.

## Escenarios

### Edición

- **Given** una IES existente
- **When** el ADMIN cambia el nombre
- **Then** recibe 200 y queda auditado

### Activación sin modelo

- **Given** una IES sin modelo asignado
- **When** el ADMIN la pasa a ACTIVE
- **Then** recibe 409

### NIT bloqueado

- **Given** una IES con archivos
- **When** cambia el NIT
- **Then** recibe 409

## Endpoints

- `PATCH /api/v1/ies/{id}`

Detalle: [funcionalidad](../../features/institutions/ies-update.md).
