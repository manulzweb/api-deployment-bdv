# Seguimiento académico

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Ficha por becario y periodo con cortes, asistencia, inglés y observaciones.

## Qué incluye

- Generación de fichas al abrir el periodo.
- Carga de cortes con cálculo de nota y estado académico, historial y correcciones con motivo.
- Flujo de cierre: solicitud del operador, aprobación o devolución del administrador.

## Límites conocidos

- Sin registro por asignaturas (modelo M5).
- El diseño pide exportar notas desde la ficha; la exportación existente es el reporte `GRADES` del dominio de monitoreo.

## Documentación detallada

- [Funcionalidades](../../features/academic-tracking/)
- [Casos de uso](../../use-cases/academic-tracking/)
- [API](../../api/academic-tracking.md)
- [Diagrama de casos de uso](../../diagrams/use-cases/academic-tracking.puml)

[Volver a la visión general](../overview.md)
