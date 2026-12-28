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
- Las colas viven en PostgreSQL y el proceso de la API; Redis solo se usa para la caché y los límites de intentos, no para las colas.

## Documentación detallada

- [Funcionalidades](../../features/monitoring/)
- [API](../../api/monitoring.md)

[Volver a la visión general](../overview.md)
