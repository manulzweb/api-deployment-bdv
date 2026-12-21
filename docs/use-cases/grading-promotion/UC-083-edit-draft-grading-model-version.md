# UC-083 — Editar versión en borrador

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-083
- **Nombre:** Editar versión en borrador
- **Actores:** Administrador
- **Permisos:** grading-model:configure + rol ADMIN
- **Precondiciones:** Versión en DRAFT.

## Escenarios

### Edición

- **Given** un borrador
- **When** el administrador envía el contenido completo
- **Then** se reemplaza y recibe 200

### Publicada

- **Given** una versión publicada
- **When** intenta editarla
- **Then** recibe 409

### Contenido inválido

- **Given** pesos en un modelo no ponderado
- **When** edita
- **Then** recibe 400

## Endpoints

- `PATCH /api/v1/grading-model-versions/{id}`

Funcionalidad: [grading-model-versioning](../../features/grading-promotion/grading-model-versioning.md)
