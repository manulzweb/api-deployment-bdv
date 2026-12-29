# refactor/split-large-daos

- El DAO de promociones se divide en evaluaciones, excepciones y promociones, y el de seguimiento en fichas, cortes y lista consolidada. Sin cambios de comportamiento ni de la API.
- Se rompe el ciclo entre `ies`, `grading-models` y `academic-periods`: el puerto `GradingModelAvailability` pasa a `common/ports`. La prueba de arquitectura ya no admite ciclos.
- Se documenta que, al abrir un periodo, una IES con unos 4000 estudiantes nuevos se queda sin fichas (F-TRK-020). No se corrige en esta rama.
