# Changelog — 16/12/2026

- **HU-14, autorreportes del estudiante: módulo funcional y publicado (rama `feature/hu-14-student-self-reports`):**
  - Añadido: banco de 26 preguntas predefinidas con sus opciones (`public.self_report_questions` y `public.self_report_options`), cargado por la migración `20261216100000_self_report_question_bank`. Tipos de respuesta: frecuencia, intensidad, binaria y texto abierto. Q18 es condicional a «Sí» en Q17.
  - Añadido: `self_report_answers` en cada IES (migración tenant `20261216100000_self_report_answers`), una fila por respuesta con FK compuesta a la opción de esa pregunta. `self_reports.answers` admite nulo; los reportes anteriores conservan su JSON y se marcan con `legacyAnswers`.
  - Añadido: configuración del cuestionario por el `ADMIN` (`self-report:configure`, permiso nuevo): `GET /self-report-questions`, `GET /self-report-questions/:id`, `GET /self-report-forms`, `GET /self-report-forms/:id` y `POST /self-report-forms`. Cada cambio crea una versión nueva, conserva las anteriores y queda en la bitácora.
  - Añadido: calculador real de la tendencia: promedio de los puntajes de las respuestas que puntúan entre su número, clasificado por las bandas de la versión (`self_report_forms.trend_bands`). Sin escala completa: `FORM_NOT_READY` y `409`; sin respuestas que puntúen: tendencia nula.
  - Añadido: exportación XLSX `GET /self-report-exports` (`SUMMARY` para quien tiene `export`; `DETAILED` con respuestas solo para el `ADMIN`), auditada como `REPORT_EXPORT`.
  - Cambiado: la disponibilidad pasa a `GET /self-report-availability` y trae el formulario (sin puntajes). Se quita `GET /self-reports/form`. El envío usa `{ questionId, optionId }` o `{ questionId, text }`.
  - Cambiado: `SelfReportsModule` queda registrado en `AppModule`; `docs/openapi.json` regenerado (tags «Self-reports» y «Self-report configuration»).
  - Eliminado: el puerto `SelfReportTrendCalculator` y su adaptador pendiente (`501`).
  - Seeds: escala y versión `sim-form-2` de **demostración** en `01-public.sql` (solo rellena puntajes nulos) y autorreportes con respuestas sintéticas del periodo abierto en `02-tenant.sql`. Idempotentes.
  - Pruebas: 244 unitarias del módulo, 38 e2e, 29 de integración con PostgreSQL y 5 de seeds. Verificación manual de 18 pasos en el entorno Docker local.
  - Pendiente: aprobar la escala oficial (puntajes y umbrales) y las decisiones de `docs/hu-14-autorreportes-estudiantes.md`, sección 11.
