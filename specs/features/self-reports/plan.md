# Plan de autorreportes del estudiante (HU-14)

## Componentes

- Controladores: `SelfReportQuestionsController`, `SelfReportFormsController`, `SelfReportAvailabilityController`, `SelfReportsController` y `SelfReportExportsController`. El módulo está registrado en `AppModule`.
- Servicios:
  - `SelfReportFormCatalog`: lectura de versiones (cada una con la copia de sus preguntas).
  - `SelfReportFormsService`: banco y versiones, con bitácora.
  - `SelfReportContextService`: estudiante, ventana, versión respondible y beneficiario.
  - `SelfReportsService`: disponibilidad y envío.
  - `SelfReportQueryService` y `SelfReportExportService`.
- Reglas puras: `self-report-window.ts`, `form-configuration.ts`, `form-selection.ts`, `self-report-answers.ts`, `trend-scoring.ts`, `self-report-eligibility.ts`, `student-identity.ts` y `answer-visibility.ts`.
- DAO: `PrismaSelfReportQuestionDao`, `PrismaSelfReportFormDao` y `PrismaSelfReportDao` (esquema de la IES más las vistas `public.v_self_reports` y `public.v_beneficiaries`).
- Puerto: `SelfReportBeneficiaryLookup` → `BeneficiariesServiceLookup` (HU-06).
- Mappers: `SelfReportMapper`, `SelfReportFormMapper` y `SelfReportWorkbookMapper`, más `common/utils/xlsx-writer.ts`.

## Pasos

1. Tipos, esquemas Zod y mappers. ✅
2. Migraciones aditivas: banco, opciones, bandas y respuestas por IES. ✅
3. Reglas de ventana, configuración, respuestas, puntuación y elegibilidad. ✅ (elegibilidad y ventanas provisionales)
4. DAO Prisma probados contra PostgreSQL. ✅
5. Servicios de configuración, envío, consulta y exportación con bitácora y evento. ✅
6. Controladores, permiso `self-report:configure`, registro en `AppModule` y OpenAPI. ✅
7. Seeds de demostración idempotentes. ✅
8. Pruebas unitarias, e2e e integración, y verificación manual en Docker. ✅
9. Revisión del 17/12/2026: versiones con copia inmutable de sus preguntas y puntajes, y detalle del estudiante sin puntajes. ✅
10. Escala oficial de puntuación. ⛔ Pendiente de aprobación del Product Owner (propuesta en `docs/hu-14-autorreportes-estudiantes.md`, sección 12).
11. Comparación con la ventana anterior. ⛔ Pendiente de regla.
