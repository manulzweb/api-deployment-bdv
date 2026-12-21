# UC-081 — Crear modelo de calificación

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-081
- **Nombre:** Crear modelo de calificación
- **Actores:** Administrador
- **Permisos:** grading-model:configure + rol ADMIN
- **Precondiciones:** Código libre.

## Escenarios

### Alta

- **Given** un administrador con un cuerpo coherente
- **When** crea el modelo
- **Then** recibe 201 y una versión 1 en DRAFT

### Código repetido

- **Given** un código ya usado con otra capitalización
- **When** crea el modelo
- **Then** recibe 409

### Incoherente

- **Given** una nota aprobatoria fuera de escala
- **When** crea el modelo
- **Then** recibe 400

### Rol

- **Given** un operador
- **When** crea el modelo
- **Then** recibe 403

## Endpoints

- `POST /api/v1/grading-models`

Funcionalidad: [grading-model-catalog](../../features/grading-promotion/grading-model-catalog.md)
