# UC-091 — Solicitar excepción de promoción

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-091
- **Nombre:** Solicitar excepción de promoción
- **Actores:** Administrador, Operador IES
- **Permisos:** promotion:run
- **Precondiciones:** Evaluación no elegible o por decidir.

## Escenarios

### Solicitud

- **Given** un beneficiario no elegible
- **When** se solicita con motivo
- **Then** queda PENDING (201)

### Duplicada

- **Given** ya existe solicitud
- **When** se pide otra
- **Then** recibe 409

### Elegible

- **Given** un beneficiario elegible
- **When** se solicita
- **Then** recibe 409

## Endpoints

- `POST /api/v1/promotion-exceptions`

Funcionalidad: [promotion-exceptions](../../features/grading-promotion/promotion-exceptions.md)
