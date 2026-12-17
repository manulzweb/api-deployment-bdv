# feature/hu-08-seguimiento-academico

- Implementa el módulo `academic-tracking` en `app/src/modules/academic-tracking/` (fichas dinámicas de seguimiento, cortes con historial cronológico en `audit_logs`, métricas, inglés extracurricular y flujo `OPEN`/`CLOSURE_REQUESTED`/`CORRECTION_PENDING`/`CLOSED`).
- Implementa `PureGradeCalculator` con `Prisma.Decimal` sin redondeo (estado con la nota exacta; notas truncadas a 2 decimales al guardar), reglas §4.4 para `NF`/`NE`/estado académico, M1–M4 (`ZERO` y proyección M3) y promedio, bloqueo transaccional `SELECT … FOR UPDATE` y traducción `P0001`/`23514` → `409`.
- Agrega generación asíncrona al abrir periodo (`TrackingEventsListener`), listado consolidado paginado sobre `public.v_*`, pruebas unitarias, E2E y de integración en PostgreSQL, y actualiza especificaciones y `docs/openapi.json`.
