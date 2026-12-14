# Changelog — 13/12/2026

- HU-03 (BDV-003), modelos de calificación: módulo `grading-models` con DAO en memoria, como IES y periodos.
  - `GET /grading-models/templates`: plantillas M1 (cortes ponderados), M2 (acumulados), M3 (porcentaje de avance), M4 (nota única) y promedio, con el mismo formato que el alta.
  - `POST /grading-models` crea el modelo con su versión 1 en `DRAFT`; `PATCH /grading-model-versions/:id` reemplaza el contenido de un borrador y responde `409` si ya está publicado.
  - `POST /grading-model-versions/:id/publish` valida la escala, la configuración según el tipo y que los pesos sumen 100, y congela la versión.
  - `POST /ies/:iesId/grading-model-assignments` pone una versión publicada en vigor para una IES o un programa desde un periodo y cierra la anterior. La primera asignación activa la IES.
  - Consultas: `GET /grading-models`, `GET /grading-models/:id`, `GET /grading-model-versions/:id` y `GET /ies/:iesId/grading-model-assignments`.
- Enums de los modelos en `common/enums` (`GradingModelType`, `CutoffGradeType`, `SingleGradeMode`…), con los mismos valores que la base de datos.
- `IesModule` usa la respuesta real de `GradingModelAvailability` cuando el módulo de modelos está cargado; sin él, conserva el comportamiento anterior.
- Swagger: etiqueta `Grading Models`; `docs/openapi.json` regenerado.
- Specs: `specs/features/grading-models/`, rutas en `specs/api.md` y las decisiones 16 a 19 en `specs/decisions/spec-discrepancies.md`.
