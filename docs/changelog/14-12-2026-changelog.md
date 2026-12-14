# Changelog — 14/12/2026

- `GET /health` respondía 404: ahora responde `200` con `{ "status": "ok" }`, sin autenticación y sin consultar la base de datos. Swagger declara la etiqueta `Health` y `docs/openapi.json` incluye la ruta.
- **Esquema `public` (`prisma/schema.prisma`, migración `20261214120000_fix_database_schema`):**
  - Añadidas claves foráneas e índices en `user.iesId` → `ies(id)` y `user.studentId` → `beneficiary_index(beneficiary_id)` (`ON DELETE RESTRICT`).
  - Añadidos índices faltantes en `ies_grading_models` (`from_period_id`, `to_period_id`), `promotion_rules` (`version_id`) y `risk_rules` (`version_id`).
  - Añadidas restricciones `CHECK` para roles válidos (`user_role_check`), coherencia de `grade_deadline` en `academic_periods`, pesos válidos en `risk_rules` y versiones positivas en `self_report_forms`.
  - Corregidas las fechas límite de notas en `prisma/seed.ts` para cumplir `start_date < grade_deadline <= end_date`.
- **Triggers y vistas consolidadas (migración `20261214120100_fix_database_triggers_and_views`):**
  - `bdv_grading_model_version_locked()` bloquea ahora ediciones y eliminaciones tanto en versiones `PUBLISHED` como `ARCHIVED` (permitiendo únicamente la transición `PUBLISHED` → `ARCHIVED`).
  - `bdv_sync_beneficiary_index()` actualiza en sitio `public.beneficiary_index` cuando cambia el documento de un beneficiario, preservando `created_at` y evitando conflictos con `user_studentId_fkey`.
  - `bdv_refresh_consolidated_views()` incluye las 18 tablas de esquema por IES.
- **Esquema por IES (`prisma/tenant/schema.prisma`, migración `20261214152714_fix_tenant_constraints`):**
  - Añadidos índices en `beneficiaries(email)`, `condonation_plans(created_by_id)` y claves foráneas de `evidences`.
  - Añadidas restricciones `CHECK` para fichas cerradas con `closed_at`, cortes marcados como `not_graded` sin nota, notas no negativas y contadores/versiones válidos en planes y evidencias.
- **Scripts, pruebas y documentación:**
  - Expuestos `npm run seed` y `npm run db:migrate:tenants` en `package.json` y actualizado `scripts/migrate-tenants.ts` para ejecutar el CLI de Prisma directamente con Node en cualquier sistema operativo.
  - Añadida la suite de integración `test/database-schema.integration-spec.ts` (Testcontainers + PostgreSQL 16).
  - Actualizadas `specs/database.md` y `specs/seeders.md`.
