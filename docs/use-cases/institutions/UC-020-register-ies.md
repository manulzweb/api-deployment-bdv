# UC-020 — Registrar IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **Actores:** ADMIN
- **Permisos:** ies:configure
- **Precondiciones:** NIT libre.

## Escenarios

### Alta

- **Given** un ADMIN con un NIT libre
- **When** envía los datos de la IES
- **Then** recibe 201 con la IES en DRAFT y se crea su carpeta

### NIT duplicado

- **Given** existe una IES con ese NIT en otra capitalización
- **When** intenta registrarla
- **Then** recibe 409

### Sin permiso

- **Given** un IES_OPERATOR
- **When** envía el alta
- **Then** recibe 403

## Endpoints

- `POST /api/v1/ies`

Detalle: [funcionalidad](../../features/institutions/ies-registration.md).
