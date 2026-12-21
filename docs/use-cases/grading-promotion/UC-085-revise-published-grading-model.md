# UC-085 — Crear nueva versión desde la publicada

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-085
- **Nombre:** Crear nueva versión desde la publicada
- **Actores:** Administrador
- **Permisos:** grading-model:configure + rol ADMIN
- **Precondiciones:** Origen publicado y último.

## Escenarios

### Revisión

- **Given** la última versión publicada
- **When** el administrador pide una revisión con motivo
- **Then** recibe 201 con un borrador version+1

### Borrador existente

- **Given** ya existe un borrador posterior
- **When** pide otra revisión
- **Then** recibe 409

## Endpoints

- `POST /api/v1/grading-model-versions`

Funcionalidad: [grading-model-versioning](../../features/grading-promotion/grading-model-versioning.md)
