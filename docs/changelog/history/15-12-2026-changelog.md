# Changelog — 15/12/2026

- HU-03, modelos de calificación, reincorporada (el PR #12 se había retirado en el PR #22 hasta corregir los periodos cerrados):
  - Persistencia en PostgreSQL: `PrismaGradingModelDao` (modelo, versión, configuración, componentes y reglas), `PrismaGradingModelAssignmentDao` y `PrismaClosedPeriodDao`. Sin cambios en la base de datos; sus triggers de `20261215000000_grading_rules` se cumplen.
  - Corrección de periodos cerrados: una asignación no puede empezar en un periodo cerrado ni cubrir uno posterior que lo esté, para todas las IES o solo para esa (`period_ies_configs.closed`), como `bdv_assert_period_not_closed`.
  - Un `programId` de una asignación debe ser un programa de esa IES (`404`).
  - Reglas REST: las plantillas pasan a `/grading-model-templates`; las listas responden `{ data, meta }`; `POST /grading-models` responde el modelo creado (con `Location`); nueva ruta `GET /ies/:iesId/grading-model-assignments/:id`.
  - Hasta 6 cortes por modelo; el promedio, de 2 a 5 notas.
  - Pruebas de integración con Testcontainers en `test/grading-models.integration-spec.ts`.
