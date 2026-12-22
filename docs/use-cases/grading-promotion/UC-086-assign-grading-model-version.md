# UC-086 — Asignar versión a IES o programa

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-086
- **Nombre:** Asignar versión a IES o programa
- **Actores:** Administrador, Operador IES delegado
- **Permisos:** grading-model:configure
- **Precondiciones:** Versión publicada y periodo no cerrado.

## Escenarios

### Asignación

- **Given** una versión publicada
- **When** se asigna desde un periodo
- **Then** recibe 201, se cierra la anterior y la IES en DRAFT se activa

### Sin delegación

- **Given** un operador de una IES sin delegación
- **When** asigna
- **Then** recibe 403

### Periodo cerrado

- **Given** un periodo cerrado desde el inicio pedido
- **When** asigna
- **Then** recibe 409

### Notas

- **Given** seguimientos abiertos con notas
- **When** asigna sin decisión y motivo
- **Then** recibe 409

## Endpoints

- `POST /api/v1/ies/{iesId}/grading-model-assignments`

Funcionalidad: [grading-model-assignment](../../features/grading-promotion/grading-model-assignment.md)
