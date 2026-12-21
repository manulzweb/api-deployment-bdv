# UC-088 — Evaluar promoción de un periodo cerrado

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-088
- **Nombre:** Evaluar promoción de un periodo cerrado
- **Actores:** Administrador, Operador IES
- **Permisos:** promotion:run
- **Precondiciones:** Periodo cerrado para la IES.

## Escenarios

### Evaluación

- **Given** un periodo cerrado
- **When** se evalúa
- **Then** cada beneficiario activo queda clasificado

### Abierto

- **Given** un periodo no cerrado
- **When** se evalúa
- **Then** recibe 409

### Alcance

- **Given** un operador
- **When** evalúa otra IES
- **Then** recibe 404

## Endpoints

- `POST /api/v1/promotion-evaluations`

Funcionalidad: [promotion-evaluation](../../features/grading-promotion/promotion-evaluation.md)
