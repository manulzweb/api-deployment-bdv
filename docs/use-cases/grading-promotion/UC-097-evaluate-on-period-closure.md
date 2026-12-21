# UC-097 — Evaluar automáticamente al cerrar un periodo

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-097
- **Nombre:** Evaluar automáticamente al cerrar un periodo
- **Actores:** Sistema
- **Permisos:** no aplica (evento interno)
- **Precondiciones:** Evento de cierre publicado.

## Escenarios

### Cierre

- **Given** se cierra un periodo o una IES
- **When** se publica el evento
- **Then** se generan evaluaciones en segundo plano

### Fallo

- **Given** la evaluación falla
- **When** ocurre el error
- **Then** solo se registra en el log, sin reintento

## Endpoints

No tiene endpoint: lo disparan los eventos `academic-period.closed` y `period-ies.closed`.

Funcionalidad: [promotion-evaluation](../../features/grading-promotion/promotion-evaluation.md)
