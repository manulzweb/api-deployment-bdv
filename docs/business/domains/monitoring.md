# Monitoreo

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Riesgo, alertas y seguimiento, tablero y reportes.

## Qué incluye

- Motor de riesgo con políticas configurables y cola de recálculo.
- Alertas, historial, cierre y acciones de seguimiento.
- Tablero (`/dashboard/students`, `/dashboard/analytics`).
- Exportaciones asíncronas de cumplimiento, notas, riesgo y planes.

## Límites conocidos

- Sin reportes de promociones ni de bitácora, ni PDF.
- Las colas viven en PostgreSQL y el proceso de la API; Redis está en Docker Compose pero el código de `app/src` no lo usa.

## Documentación detallada

- [Funcionalidades](../../features/monitoring/)
- [Casos de uso](../../use-cases/monitoring/)
- [API](../../api/monitoring.md)
- [Diagrama de casos de uso](../../diagrams/use-cases/monitoring.puml)

[Volver a la visión general](../overview.md)
