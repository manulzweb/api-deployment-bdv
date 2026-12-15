# Changelog — 15/12/2026

- **HU-14, autorreportes del estudiante (`src/modules/self-reports/`), persistencia real (rama `feature/hu-14-student-self-reports`):**
  - Fusionada `develop` en la rama. `openWindow` recorre ahora todas las páginas de `AcademicPeriodsService.findAll({ status: OPEN })`.
  - Añadido: `PrismaSelfReportFormDao` lee las versiones activas de `public.self_report_forms` y valida sus preguntas con Zod. Una versión mal formada responde `409`.
  - Añadido: `PrismaSelfReportDao` escribe y lee en el esquema de la IES (`TenantPrismaService`) y consulta todas las IES con `public.v_self_reports` y `public.v_beneficiaries`. El índice único `(beneficiary_id, period_id, window_name)` se traduce a `409`; las demás fallas de base de datos no.
  - Añadido: el envío guarda el autorreporte y su bitácora en una sola transacción de la IES (`TenantTransactionRunner` + `PrismaAuditLogger`). La bitácora incluye `student_id` y no guarda respuestas. El evento `self-report.submitted` se publica después del commit.
  - Añadido: el beneficiario se lee con `BeneficiariesService.findOne` (HU-06). `BeneficiariesModule` exporta ahora `BeneficiariesService`; es el único cambio en HU-06.
  - Añadido: unas respuestas guardadas en otro formato responden `500` genérico y registran solo el id del reporte.
  - Eliminados los DAO y el lookup "pendientes" que respondían `501`.
  - Cambiado: Swagger del controlador sigue `openapi-errors.ts` (sin `401`, `403` ni cuerpos de error a mano) y la lista usa `pageResponseSchema`.
  - Sin cambios: el envío sigue respondiendo `501` porque no hay fórmula de tendencia aprobada, y el módulo no está registrado en `AppModule`, así que `docs/openapi.json` no cambia. No hay migraciones ni cambios en Prisma.
  - Pruebas: 161 unitarias del módulo, 21 e2e y 21 de integración nuevas (`test/self-reports.integration-spec.ts`, Testcontainers + PostgreSQL 16).
  - Documentación: `docs/hu-14-autorreportes-estudiantes.md` y `specs/features/self-reports/` (spec, plan y tareas), con las decisiones pendientes agrupadas por responsable.
