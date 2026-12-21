# UC-084 — Publicar versión

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-084
- **Nombre:** Publicar versión
- **Actores:** Administrador
- **Permisos:** grading-model:configure + rol ADMIN
- **Precondiciones:** Versión en DRAFT completa.

## Escenarios

### Publicación

- **Given** un borrador completo
- **When** el administrador lo publica
- **Then** queda PUBLISHED e inmutable

### Pesos

- **Given** pesos que no suman 100
- **When** publica
- **Then** recibe 400

### Repetida

- **Given** una versión ya publicada
- **When** publica
- **Then** recibe 409

## Endpoints

- `POST /api/v1/grading-model-versions/{id}/publish`

Funcionalidad: [grading-model-versioning](../../features/grading-promotion/grading-model-versioning.md)
