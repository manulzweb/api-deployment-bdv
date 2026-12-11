# Especificación de la base de datos de Beca de tu Vida

## 1. Base de datos

- Motor: PostgreSQL.
- ORM: Prisma 7 con `@prisma/adapter-pg`; el cliente se genera en `src/generated/prisma`.
- Esquema: `prisma/schema.prisma`.
- Cambios de esquema: migraciones en `prisma/migrations/`.
- Conexión: `DATABASE_URL` (ver `prisma.config.ts`).
- Datos iniciales: seed (pendiente, ver `seeders.md`).

## 2. Tablas existentes

### user, session, account, verification, jwks

Son de better-auth: sus nombres de tabla y columna deben coincidir con los que espera `src/modules/auth/config/better-auth.config.ts`.

Campos propios en `user`:

- `role`: TEXT, no nulo, por defecto `'STUDENT'`. Valores: `ADMIN`, `SUPERVISOR`, `IES_OPERATOR`, `STUDENT`.
- `iesId`: TEXT, nulo. IES del operador (o del estudiante).
- `studentId`: TEXT, nulo. Registro del estudiante, para el rol `STUDENT`.

### audit_logs

- `id`: UUID, clave primaria.
- `user_id`, `user_role`: TEXT, no nulos.
- `ies_id`: TEXT, nulo.
- `action`: enum `AuditAction` (`CREATE`, `UPDATE`, `SOFT_DELETE`, `STATUS_CHANGE`, `PROMOTION`, `PERIOD_REOPEN`, `EVIDENCE_UPLOAD`, `REPORT_EXPORT`).
- `entity`, `entity_id`: TEXT, no nulos.
- `student_id`: TEXT, nulo.
- `old_value`, `new_value`: JSONB, nulos.
- `reason`: TEXT, nulo.
- `source_ip`: TEXT, nulo.
- `created_at`: TIMESTAMP, no nulo.

Índices: `(student_id, created_at)`, `user_id`, `ies_id`, `(entity, entity_id)`, `created_at`.

Un trigger rechaza `UPDATE`, `DELETE` y `TRUNCATE`.

## 3. IES y periodos

Migración `20261211180000_ies_and_academic_periods`. Los servicios escriben en una transacción interactiva de Prisma junto con su fila de `audit_logs`; si algo falla, se revierte todo. El NIT y el código del periodo se guardan en mayúsculas, así que su índice único no distingue mayúsculas. Si dos peticiones simultáneas chocan con un índice único, el repositorio traduce el error de Prisma `P2002` a 409 (`conflictOnDuplicate` en `src/database/unique-conflict.ts`).

### ies

- `id`: UUID, clave primaria.
- `name`: VARCHAR(200), no nulo.
- `tax_id`: VARCHAR(30), único, no nulo; se guarda en mayúsculas.
- `contact_info`: JSONB, nulo.
- `status`: `DRAFT` | `ACTIVE` | `INACTIVE`, no nulo.
- `delegates_grading_model`: BOOLEAN, no nulo (pendiente: hoy no existe en el tipo `Ies`; lo usa `AccessPolicy.canConfigureGradingModel`).
- `created_at`, `updated_at`: TIMESTAMPTZ.

### academic_periods

- `id`: UUID, clave primaria.
- `code`: VARCHAR(30), único, no nulo; se guarda en mayúsculas.
- `start_date`, `end_date`, `grade_deadline`: TIMESTAMPTZ, no nulos.
- `grade_cutoff_windows`, `self_report_windows`: JSONB.
- `status`: `SCHEDULED` | `OPEN` | `CLOSED`, no nulo.
- `created_at`, `updated_at`: TIMESTAMPTZ.

### period_ies_configs

- `period_id`: FK a `academic_periods`.
- `ies_id`: FK a `ies`.
- `extended_deadline`: TIMESTAMPTZ, nulo.
- `extension_reason`: TEXT, nulo.
- `closed`: BOOLEAN, no nulo.
- `closed_at`: TIMESTAMPTZ, nulo.
- `closing_reason`: TEXT, nulo.
- `id`: UUID, clave primaria; `(period_id, ies_id)` es único.
- `created_at`, `updated_at`: TIMESTAMPTZ.

### beneficiaries (pendiente)

Campos de `docs/hu-06-registro-administracion-beneficiarios.md`: `full_name`, `document_number` (único), `email`, `phone`, `origin_school`, `ies_id`, `program_id`, `current_semester`, `admission_date`, `cohort_year`, `status`.

## 4. Migraciones

| Migración                      | Contenido                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------ |
| `20261210000000_auth`          | Tablas de better-auth                                                                      |
| `20261210162233_audit_logs`    | Enum `AuditAction`, tabla `audit_logs` y trigger de solo inserción                         |
| `20261211120000_english_roles` | `estudianteId` → `studentId`; roles `OPERADOR` → `IES_OPERATOR` y `ESTUDIANTE` → `STUDENT` |
