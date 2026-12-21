# Beca de tu Vida — Backend

API de la plataforma Beca de tu Vida: seguimiento de becarios de un programa de becas en varias instituciones de educación superior (IES).

**Tecnologías:** Node.js 22, TypeScript, NestJS 12, Prisma 7, PostgreSQL 16, better-auth, Zod y Vitest.

> Documentación obtenida por ingeniería inversa del código de la rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Manda el código: si algo difiere, el documento está desactualizado.

**Antes de desplegar**, lee los [hallazgos de seguridad](docs/security/security-findings.md) y la [deuda técnica](docs/audit/technical-debt.md). En este commit, el enlace de recuperación de contraseña enviado por correo responde 403 (F-IAM-001), no hay forma de crear el primer `ADMIN` en producción (F-PLT-001) y los filtros de PDF y DOCX se pueden eludir (F-CON-01, F-CON-02, F-SEC-01).

Accesos rápidos: [índice de documentación](docs/README.md) · [puesta en marcha](#10-instalación-y-configuración) · [rutas](#5-catálogo-de-rutas-http) · [seguridad](#4-seguridad) · [contribuir](.github/CONTRIBUTING.md)

## Manual de usuario

Para quienes usan la aplicación: [manual de usuario](docs/user-guide/README.md) y su [versión en PDF](docs/user-guide/manual-de-usuario.pdf).

## 1. Descripción del sistema

**Propósito.** Dar a la Secretaría de Educación y a las IES una fuente común sobre cada becario: en qué programa está, cómo va académicamente, si promueve de semestre, qué reporta sobre su bienestar, cómo avanza en la condonación del beneficio y qué riesgo presenta.

**Problema que resuelve.** El seguimiento depende de varias instituciones con modelos de calificación y calendarios distintos. La API normaliza ese seguimiento, controla plazos y cierres, deja rastro de los cambios y alerta sobre situaciones de riesgo.

**Alcance.** Este repositorio es solo el backend (API REST). La interfaz web no está aquí. Lo que el [diseño funcional](docs/diseno-funcional/diseno-funcional-v1.0.md) pide y el código no tiene figura en la [visión de negocio](docs/business/overview.md).

| Actor                          | Rol en el código | Alcance            |
| ------------------------------ | ---------------- | ------------------ |
| Administrador de la Secretaría | `ADMIN`          | Global             |
| Supervisor de la Secretaría    | `SUPERVISOR`     | Global             |
| Operador de IES                | `IES_OPERATOR`   | Su IES             |
| Becario                        | `STUDENT`        | Su propio registro |

Actores no humanos: trabajador de riesgo, barrido de alertas, trabajador de exportaciones, manejadores de eventos, migrador de IES y servidor SMTP. Detalle en [actores](docs/business/actors.md), [reglas transversales](docs/business/business-rules.md) y [glosario](docs/business/glossary.md).

## 2. Arquitectura general

Monolito modular de NestJS: un módulo por funcionalidad con capas controller → service → DAO, validación con Zod y mappers de respuesta. PostgreSQL con un esquema `public` compartido y un esquema `ies_*` por institución. El trabajo en segundo plano (riesgo, reportes, barridos, eventos en memoria) corre en el mismo proceso que la API.

| Capa                  | Tecnología                         |
| --------------------- | ---------------------------------- |
| HTTP                  | NestJS 12 sobre Express 5          |
| Autenticación         | better-auth (sesiones) y JWT EdDSA |
| Validación y contrato | Zod 4 y OpenAPI generado           |
| Persistencia          | Prisma 7 y PostgreSQL 16           |
| Archivos              | Disco local                        |
| Correo                | SMTP                               |

Dependencias internas y externas: [dependencies.md](docs/architecture/dependencies.md). Redis figura en Docker Compose, pero el código de la API no lo usa.

### Contexto (C4)

```mermaid
flowchart TB
  admin["ADMIN / SUPERVISOR"]
  ies["Operador de IES"]
  stu["Becario"]
  web["Frontend web (fuera de este repositorio)"]
  bdv["Beca de tu Vida: backend"]
  smtp["Servidor SMTP"]
  admin --> web
  ies --> web
  stu --> web
  web -->|"HTTPS/JSON"| bdv
  bdv -->|"SMTP"| smtp
```

### Contenedores (C4)

```mermaid
flowchart TB
  web["Frontend web (externo)"]
  subgraph sys["Beca de tu Vida"]
    api["API NestJS (HTTP y tareas periódicas)"]
    mig["tenant-migrator"]
    db[("PostgreSQL 16: public e ies_*")]
    files[("Volumen de archivos")]
    redis[("Redis: declarado, sin uso")]
  end
  smtp["SMTP (externo)"]
  web --> api
  api --> db
  api --> files
  api --> smtp
  mig -->|"DDL"| db
  api -.->|"solo depends_on"| redis
```

Más detalle: [visión de arquitectura](docs/architecture/overview.md), [componentes](docs/architecture/components.md), [flujo de datos](docs/diagrams/architecture/data-flow.md) y [decisiones](docs/architecture/architectural-decisions.md).

## 3. Funcionalidades del sistema

Cada funcionalidad enlaza a su documento, con ruta feliz, excepciones, contrato, diagramas, pruebas y trazabilidad. El texto de cada regla `BR-…` está en ese documento. Resumen por dominio: [docs/business/domains](docs/business/domains/).

### Identidad y acceso

#### Autenticación y sesiones

- **Estado:** Implementado
- **Actores:** Todos los roles
- **Permisos:** `público`
- **Reglas principales:** BR-IAM-008..012
- **Endpoints:** POST /api/v1/auth/login; POST /api/v1/auth/refresh; POST /api/v1/auth/logout
- **Módulos:** auth
- **Documentación técnica y diagramas:** [detalle](docs/features/identity-access/session-authentication.md)
- **Casos de uso:** [UC-001](docs/use-cases/identity-access/UC-001-sign-in.md), [UC-002](docs/use-cases/identity-access/UC-002-issue-access-token.md), [UC-003](docs/use-cases/identity-access/UC-003-sign-out.md)

#### Usuario actual y control de acceso

- **Estado:** Implementado
- **Actores:** Usuario autenticado
- **Permisos:** `cualquier autenticado`
- **Reglas principales:** BR-IAM-001..007, 036, 037
- **Endpoints:** GET /api/v1/auth/me
- **Módulos:** auth, common
- **Documentación técnica y diagramas:** [detalle](docs/features/identity-access/access-control.md)
- **Casos de uso:** [UC-004](docs/use-cases/identity-access/UC-004-get-current-user.md)

#### Recuperación y definición de contraseña

- **Estado:** Parcialmente implementado
- **Actores:** Titular
- **Permisos:** `público`
- **Reglas principales:** BR-IAM-013..018
- **Endpoints:** POST /api/v1/auth/forgot-password; POST /api/v1/auth/reset-password
- **Módulos:** password-recovery, auth, mail, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/identity-access/password-recovery.md)
- **Casos de uso:** [UC-005](docs/use-cases/identity-access/UC-005-request-password-reset.md), [UC-006](docs/use-cases/identity-access/UC-006-reset-password.md)

#### Administración de usuarios

- **Estado:** Implementado
- **Actores:** ADMIN
- **Permisos:** `users:manage`
- **Reglas principales:** BR-IAM-019..031
- **Endpoints:** GET/POST /api/v1/users; GET/PATCH /api/v1/users/{id}; PATCH /api/v1/users/{id}/status
- **Módulos:** users
- **Documentación técnica y diagramas:** [detalle](docs/features/identity-access/user-management.md)
- **Casos de uso:** [UC-007](docs/use-cases/identity-access/UC-007-create-user.md), [UC-008](docs/use-cases/identity-access/UC-008-list-users.md), [UC-009](docs/use-cases/identity-access/UC-009-get-user.md), [UC-010](docs/use-cases/identity-access/UC-010-update-user.md), [UC-011](docs/use-cases/identity-access/UC-011-change-user-status.md)

#### Envío de correo transaccional

- **Estado:** Implementado
- **Actores:** Sistema
- **Permisos:** `-`
- **Reglas principales:** BR-IAM-038, 039
- **Endpoints:** -
- **Módulos:** mail
- **Documentación técnica y diagramas:** [detalle](docs/features/identity-access/email-delivery.md)
- **Casos de uso:** [UC-012](docs/use-cases/identity-access/UC-012-send-transactional-email.md)

#### Bitácora de auditoría

- **Estado:** Implementado
- **Actores:** ADMIN, Sistema
- **Permisos:** `audit-log:view`
- **Reglas principales:** BR-IAM-032..035
- **Endpoints:** GET /api/v1/audit-entries
- **Módulos:** audit, common
- **Documentación técnica y diagramas:** [detalle](docs/features/identity-access/audit-log.md)
- **Casos de uso:** [UC-013](docs/use-cases/identity-access/UC-013-query-audit-log.md), [UC-014](docs/use-cases/identity-access/UC-014-record-audit-entry.md)

Diagrama UML de casos de uso del dominio: [identity-access.puml](docs/diagrams/use-cases/identity-access.puml).

### Instituciones, programas y periodos

#### Registro de IES

- **Estado:** Implementado
- **Actores:** ADMIN
- **Permisos:** `ies:configure`
- **Reglas principales:** BR-INS-01, BR-INS-02, BR-INS-03, BR-INS-04
- **Endpoints:** POST /api/v1/ies
- **Módulos:** ies, storage, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/ies-registration.md)
- **Casos de uso:** [UC-020](docs/use-cases/institutions/UC-020-register-ies.md)

#### Consulta de IES

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** `cualquier autenticado`
- **Reglas principales:** BR-INS-08
- **Endpoints:** GET /api/v1/ies; GET /api/v1/ies/{id}
- **Módulos:** ies, auth
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/ies-query.md)
- **Casos de uso:** [UC-021](docs/use-cases/institutions/UC-021-view-ies.md)

#### Actualización y estado de IES

- **Estado:** Implementado
- **Actores:** ADMIN
- **Permisos:** `ies:configure`
- **Reglas principales:** BR-INS-01, BR-INS-02, BR-INS-04, BR-INS-05, BR-INS-06, BR-INS-09
- **Endpoints:** PATCH /api/v1/ies/{id}
- **Módulos:** ies, grading-models, storage, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/ies-update.md)
- **Casos de uso:** [UC-022](docs/use-cases/institutions/UC-022-update-ies.md)

#### Activación automática de IES

- **Estado:** Implementado
- **Actores:** Sistema
- **Permisos:** `ninguno (interno)`
- **Reglas principales:** BR-INS-07
- **Endpoints:** -
- **Módulos:** ies, grading-models, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/ies-automatic-activation.md)
- **Casos de uso:** [UC-023](docs/use-cases/institutions/UC-023-activate-ies-on-grading-model.md)

#### Gestión de programas

- **Estado:** Implementado
- **Actores:** ADMIN
- **Permisos:** `ies:configure`
- **Reglas principales:** BR-INS-10, BR-INS-11, BR-INS-12, BR-INS-13
- **Endpoints:** POST /api/v1/programs; PATCH /api/v1/programs/{id}; PATCH /api/v1/programs/{id}/status
- **Módulos:** programs, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/program-management.md)
- **Casos de uso:** [UC-024](docs/use-cases/institutions/UC-024-register-program.md), [UC-025](docs/use-cases/institutions/UC-025-update-program.md), [UC-026](docs/use-cases/institutions/UC-026-change-program-status.md)

#### Consulta de programas y totales

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** `cualquier autenticado`
- **Reglas principales:** BR-INS-14, BR-INS-15
- **Endpoints:** GET /api/v1/programs; GET /api/v1/programs/{id}; GET /api/v1/program-stats
- **Módulos:** programs, auth
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/program-query.md)
- **Casos de uso:** [UC-027](docs/use-cases/institutions/UC-027-view-programs.md), [UC-028](docs/use-cases/institutions/UC-028-view-program-stats.md)

#### Registro y edición de periodos

- **Estado:** Implementado
- **Actores:** ADMIN
- **Permisos:** `ies:configure`
- **Reglas principales:** BR-INS-16, BR-INS-17, BR-INS-18, BR-INS-19, BR-INS-20, BR-INS-21, BR-INS-22
- **Endpoints:** POST /api/v1/academic-periods; PATCH /api/v1/academic-periods/{id}
- **Módulos:** academic-periods, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/academic-period-management.md)
- **Casos de uso:** [UC-029](docs/use-cases/institutions/UC-029-create-academic-period.md), [UC-030](docs/use-cases/institutions/UC-030-update-academic-period.md)

#### Consulta de periodos y configuración por IES

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** `cualquier autenticado`
- **Reglas principales:** BR-INS-23, BR-INS-31
- **Endpoints:** GET /api/v1/academic-periods; GET /api/v1/academic-periods/{id}; GET /api/v1/academic-periods/{periodId}/ies; GET /api/v1/academic-periods/{periodId}/ies/{iesId}
- **Módulos:** academic-periods, auth
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/academic-period-query.md)
- **Casos de uso:** [UC-031](docs/use-cases/institutions/UC-031-view-academic-periods.md), [UC-035](docs/use-cases/institutions/UC-035-view-period-ies-settings.md)

#### Apertura, cierre y reapertura

- **Estado:** Implementado
- **Actores:** ADMIN
- **Permisos:** `ies:configure, period-closure:approve, period:reopen`
- **Reglas principales:** BR-INS-24, BR-INS-25
- **Endpoints:** POST /api/v1/academic-periods/{id}/open; POST /api/v1/academic-periods/{id}/close; POST /api/v1/academic-periods/{id}/reopen
- **Módulos:** academic-periods, audit, academic-tracking, promotions, notifications, risk
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/academic-period-lifecycle.md)
- **Casos de uso:** [UC-032](docs/use-cases/institutions/UC-032-open-academic-period.md), [UC-033](docs/use-cases/institutions/UC-033-close-academic-period.md), [UC-034](docs/use-cases/institutions/UC-034-reopen-academic-period.md)

#### Prórroga por IES

- **Estado:** Implementado
- **Actores:** ADMIN
- **Permisos:** `ies:configure`
- **Reglas principales:** BR-INS-26, BR-INS-27, BR-INS-32
- **Endpoints:** POST /api/v1/academic-periods/{periodId}/ies/{iesId}/extend-deadline
- **Módulos:** academic-periods, ies, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/period-deadline-extension.md)
- **Casos de uso:** [UC-036](docs/use-cases/institutions/UC-036-extend-ies-deadline.md)

#### Cierre por IES

- **Estado:** Implementado
- **Actores:** IES_OPERATOR, ADMIN
- **Permisos:** `period-closure:request, period-closure:approve`
- **Reglas principales:** BR-INS-28, BR-INS-29, BR-INS-30, BR-INS-32
- **Endpoints:** POST /api/v1/academic-periods/{periodId}/ies/{iesId}/request-closure; POST /api/v1/academic-periods/{periodId}/ies/{iesId}/close; POST /api/v1/academic-periods/{periodId}/ies/{iesId}/reject-closure
- **Módulos:** academic-periods, ies, audit, promotions, risk
- **Documentación técnica y diagramas:** [detalle](docs/features/institutions/period-ies-closure.md)
- **Casos de uso:** [UC-037](docs/use-cases/institutions/UC-037-request-ies-closure.md), [UC-038](docs/use-cases/institutions/UC-038-approve-ies-closure.md), [UC-039](docs/use-cases/institutions/UC-039-reject-ies-closure.md)

Diagrama UML de casos de uso del dominio: [institutions.puml](docs/diagrams/use-cases/institutions.puml).

### Beneficiarios

#### Registro individual

- **Estado:** Implementado
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `students:manage`
- **Reglas principales:** BR-BEN-001..007, 010
- **Endpoints:** POST /api/v1/beneficiaries
- **Módulos:** beneficiaries, ies, programs, users, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/beneficiaries/registration.md)
- **Casos de uso:** [UC-040](docs/use-cases/beneficiaries/UC-040-register-beneficiary.md)

#### Consulta de beneficiarios

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR
- **Permisos:** `students:view`
- **Reglas principales:** BR-BEN-011..014
- **Endpoints:** GET /api/v1/beneficiaries; GET /api/v1/beneficiaries/{id}
- **Módulos:** beneficiaries, auth
- **Documentación técnica y diagramas:** [detalle](docs/features/beneficiaries/search-and-detail.md)
- **Casos de uso:** [UC-041](docs/use-cases/beneficiaries/UC-041-list-beneficiaries.md), [UC-042](docs/use-cases/beneficiaries/UC-042-get-beneficiary.md)

#### Actualizacion y correccion de matricula

- **Estado:** Implementado
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `students:manage`
- **Reglas principales:** BR-BEN-015..020
- **Endpoints:** PATCH /api/v1/beneficiaries/{id}
- **Módulos:** beneficiaries, users, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/beneficiaries/update.md)
- **Casos de uso:** [UC-043](docs/use-cases/beneficiaries/UC-043-update-beneficiary.md), [UC-044](docs/use-cases/beneficiaries/UC-044-correct-enrollment.md)

#### Estados del beneficiario

- **Estado:** Implementado
- **Actores:** ADMIN, IES_OPERATOR, SUPERVISOR
- **Permisos:** `students:manage, benefit:reverse`
- **Reglas principales:** BR-BEN-021..026
- **Endpoints:** PATCH /api/v1/beneficiaries/{id}/status
- **Módulos:** beneficiaries, promotions, condonation-plans
- **Documentación técnica y diagramas:** [detalle](docs/features/beneficiaries/status-lifecycle.md)
- **Casos de uso:** [UC-045](docs/use-cases/beneficiaries/UC-045-change-status.md), [UC-046](docs/use-cases/beneficiaries/UC-046-reverse-benefit-loss.md), [UC-047](docs/use-cases/beneficiaries/UC-047-apply-promotion-outcome.md)

#### Importacion masiva desde Excel

- **Estado:** Implementado
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `students:manage`
- **Reglas principales:** BR-BEN-027..034
- **Endpoints:** POST /api/v1/beneficiaries/import/validate; POST /api/v1/beneficiaries/import
- **Módulos:** beneficiaries
- **Documentación técnica y diagramas:** [detalle](docs/features/beneficiaries/bulk-import.md)
- **Casos de uso:** [UC-048](docs/use-cases/beneficiaries/UC-048-review-import-workbook.md), [UC-049](docs/use-cases/beneficiaries/UC-049-import-beneficiaries.md)

#### Cuentas de estudiante

- **Estado:** Implementado
- **Actores:** Sistema, Estudiante
- **Permisos:** `-`
- **Reglas principales:** BR-BEN-008, 009
- **Endpoints:** -
- **Módulos:** beneficiaries, users, mail, auth
- **Documentación técnica y diagramas:** [detalle](docs/features/beneficiaries/student-accounts.md)
- **Casos de uso:** [UC-050](docs/use-cases/beneficiaries/UC-050-provision-student-account.md)

Diagrama UML de casos de uso del dominio: [beneficiaries.puml](docs/diagrams/use-cases/beneficiaries.puml).

### Seguimiento académico

#### Apertura de fichas

- **Estado:** Implementado
- **Actores:** Operador IES, Sistema
- **Permisos:** `tracking-record:create`
- **Reglas principales:** BR-TRK-001..007
- **Endpoints:** POST /api/v1/tracking-records
- **Módulos:** academic-tracking, academic-periods, grading-models, promotions
- **Documentación técnica y diagramas:** [detalle](docs/features/academic-tracking/record-creation.md)
- **Casos de uso:** [UC-060](docs/use-cases/academic-tracking/UC-060-open-tracking-record.md), [UC-061](docs/use-cases/academic-tracking/UC-061-generate-records-on-period-opened.md), [UC-062](docs/use-cases/academic-tracking/UC-062-align-record-on-promotion.md)

#### Consulta y consolidado

- **Estado:** Implementado
- **Actores:** Administrador, Supervisor, Operador IES, Estudiante
- **Permisos:** `tracking-record:create | tracking-record:review | reports:view`
- **Reglas principales:** BR-TRK-030
- **Endpoints:** GET /api/v1/tracking-records; GET /api/v1/tracking-records/{id}; GET /api/v1/beneficiaries/{beneficiaryId}/tracking-records/{periodId}
- **Módulos:** academic-tracking, auth
- **Documentación técnica y diagramas:** [detalle](docs/features/academic-tracking/record-query.md)
- **Casos de uso:** [UC-063](docs/use-cases/academic-tracking/UC-063-list-consolidated-tracking.md), [UC-064](docs/use-cases/academic-tracking/UC-064-view-tracking-record.md)

#### Registro de notas por corte

- **Estado:** Implementado
- **Actores:** Operador IES
- **Permisos:** `tracking-record:create`
- **Reglas principales:** BR-TRK-008,009,011..016,032
- **Endpoints:** POST /api/v1/tracking-records/{id}/cutoff-grades
- **Módulos:** academic-tracking, risk, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/academic-tracking/cutoff-grades.md)
- **Casos de uso:** [UC-065](docs/use-cases/academic-tracking/UC-065-register-cutoff-grade.md)

#### Corrección e historial de notas

- **Estado:** Implementado
- **Actores:** Administrador, Supervisor, Operador IES, Estudiante
- **Permisos:** `tracking-record:create | tracking-record:review | reports:view`
- **Reglas principales:** BR-TRK-010,031
- **Endpoints:** PATCH /api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}; GET .../history
- **Módulos:** academic-tracking, audit, risk
- **Documentación técnica y diagramas:** [detalle](docs/features/academic-tracking/cutoff-correction-history.md)
- **Casos de uso:** [UC-066](docs/use-cases/academic-tracking/UC-066-correct-submitted-grade.md), [UC-067](docs/use-cases/academic-tracking/UC-067-view-grade-history.md)

#### Métricas e inglés

- **Estado:** Implementado
- **Actores:** Operador IES
- **Permisos:** `tracking-record:create`
- **Reglas principales:** BR-TRK-023..025
- **Endpoints:** PATCH /api/v1/tracking-records/{id}/metrics
- **Módulos:** academic-tracking, risk, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/academic-tracking/metrics-english.md)
- **Casos de uso:** [UC-068](docs/use-cases/academic-tracking/UC-068-update-metrics-and-english.md)

#### Cálculo de estado y advertencias

- **Estado:** Implementado
- **Actores:** Sistema
- **Permisos:** `no aplica`
- **Reglas principales:** BR-TRK-017..022
- **Endpoints:** sin endpoint
- **Módulos:** academic-tracking
- **Documentación técnica y diagramas:** [detalle](docs/features/academic-tracking/grade-calculation.md)
- **Casos de uso:** [UC-069](docs/use-cases/academic-tracking/UC-069-calculate-grades-and-status.md)

#### Cierre y devolución

- **Estado:** Implementado
- **Actores:** Operador IES, Administrador
- **Permisos:** `tracking-record:create | tracking-record:review`
- **Reglas principales:** BR-TRK-026..029
- **Endpoints:** POST .../request-closure; .../close; .../return-for-correction
- **Módulos:** academic-tracking, academic-periods, risk, audit
- **Documentación técnica y diagramas:** [detalle](docs/features/academic-tracking/closure-workflow.md)
- **Casos de uso:** [UC-070](docs/use-cases/academic-tracking/UC-070-request-record-closure.md), [UC-071](docs/use-cases/academic-tracking/UC-071-approve-and-close-record.md), [UC-072](docs/use-cases/academic-tracking/UC-072-return-record-for-correction.md)

Diagrama UML de casos de uso del dominio: [academic-tracking.puml](docs/diagrams/use-cases/academic-tracking.puml).

### Modelos de calificación y promoción

#### Catálogo de modelos de calificación

- **Estado:** Implementado
- **Actores:** Administrador, Operador IES, autenticados
- **Permisos:** `grading-model:configure / autenticado`
- **Reglas principales:** BR-GRP-001, BR-GRP-002, BR-GRP-003, BR-GRP-004, BR-GRP-005, BR-GRP-006, BR-GRP-007, BR-GRP-008, BR-GRP-009, BR-GRP-010
- **Endpoints:** GET /api/v1/grading-model-templates, POST /api/v1/grading-models, GET /api/v1/grading-models, GET /api/v1/grading-models/{id}, GET /api/v1/grading-model-versions/{id}
- **Módulos:** grading-models
- **Documentación técnica y diagramas:** [detalle](docs/features/grading-promotion/grading-model-catalog.md)
- **Casos de uso:** [UC-080](docs/use-cases/grading-promotion/UC-080-list-grading-model-templates.md), [UC-081](docs/use-cases/grading-promotion/UC-081-create-grading-model.md), [UC-082](docs/use-cases/grading-promotion/UC-082-browse-grading-model-catalog.md)

#### Versionado y publicación de modelos

- **Estado:** Implementado
- **Actores:** Administrador
- **Permisos:** `grading-model:configure`
- **Reglas principales:** BR-GRP-011, BR-GRP-012, BR-GRP-013, BR-GRP-014
- **Endpoints:** PATCH /api/v1/grading-model-versions/{id}, POST /api/v1/grading-model-versions/{id}/publish, POST /api/v1/grading-model-versions
- **Módulos:** grading-models
- **Documentación técnica y diagramas:** [detalle](docs/features/grading-promotion/grading-model-versioning.md)
- **Casos de uso:** [UC-083](docs/use-cases/grading-promotion/UC-083-edit-draft-grading-model-version.md), [UC-084](docs/use-cases/grading-promotion/UC-084-publish-grading-model-version.md), [UC-085](docs/use-cases/grading-promotion/UC-085-revise-published-grading-model.md)

#### Asignación de modelos a IES y programas

- **Estado:** Parcialmente implementado
- **Actores:** Administrador, Operador IES
- **Permisos:** `grading-model:configure / autenticado`
- **Reglas principales:** BR-GRP-015, BR-GRP-016, BR-GRP-017, BR-GRP-018, BR-GRP-019, BR-GRP-020, BR-GRP-021, BR-GRP-022, BR-GRP-023
- **Endpoints:** POST /api/v1/ies/{iesId}/grading-model-assignments, GET /api/v1/ies/{iesId}/grading-model-assignments, GET /api/v1/ies/{iesId}/grading-model-assignments/{id}
- **Módulos:** grading-models, ies, academic-periods, programs
- **Documentación técnica y diagramas:** [detalle](docs/features/grading-promotion/grading-model-assignment.md)
- **Casos de uso:** [UC-086](docs/use-cases/grading-promotion/UC-086-assign-grading-model-version.md), [UC-087](docs/use-cases/grading-promotion/UC-087-view-grading-model-assignments.md)

#### Evaluación y ajuste de promoción

- **Estado:** Implementado
- **Actores:** Administrador, Operador IES, Supervisor, Sistema
- **Permisos:** `promotion:run | promotion:approve-exception | reports:view`
- **Reglas principales:** BR-GRP-024, BR-GRP-025, BR-GRP-026, BR-GRP-027, BR-GRP-028, BR-GRP-029, BR-GRP-030, BR-GRP-031, BR-GRP-032, BR-GRP-033, BR-GRP-046
- **Endpoints:** POST /api/v1/promotion-evaluations, GET /api/v1/promotion-evaluations, GET /api/v1/promotion-evaluations/{id}, PATCH /api/v1/promotion-evaluations/{id}/adjustment
- **Módulos:** promotions, grading-models, self-reports, academic-periods
- **Documentación técnica y diagramas:** [detalle](docs/features/grading-promotion/promotion-evaluation.md)
- **Casos de uso:** [UC-088](docs/use-cases/grading-promotion/UC-088-evaluate-promotion.md), [UC-089](docs/use-cases/grading-promotion/UC-089-view-promotion-evaluations.md), [UC-090](docs/use-cases/grading-promotion/UC-090-adjust-promotion-evaluation.md), [UC-097](docs/use-cases/grading-promotion/UC-097-evaluate-on-period-closure.md)

#### Excepciones de promoción

- **Estado:** Implementado
- **Actores:** Administrador, Operador IES, Supervisor
- **Permisos:** `promotion:run | promotion:approve-exception`
- **Reglas principales:** BR-GRP-034, BR-GRP-035, BR-GRP-036
- **Endpoints:** POST /api/v1/promotion-exceptions, GET /api/v1/promotion-exceptions, GET /api/v1/promotion-exceptions/{id}, POST /api/v1/promotion-exceptions/{id}/approve, POST /api/v1/promotion-exceptions/{id}/reject
- **Módulos:** promotions
- **Documentación técnica y diagramas:** [detalle](docs/features/grading-promotion/promotion-exceptions.md)
- **Casos de uso:** [UC-091](docs/use-cases/grading-promotion/UC-091-request-promotion-exception.md), [UC-092](docs/use-cases/grading-promotion/UC-092-view-promotion-exceptions.md), [UC-093](docs/use-cases/grading-promotion/UC-093-review-promotion-exception.md)

#### Ejecución e historial de promociones

- **Estado:** Implementado
- **Actores:** Administrador, Operador IES, Supervisor, Estudiante
- **Permisos:** `promotion:run | promotion:approve-exception | reports:view`
- **Reglas principales:** BR-GRP-037, BR-GRP-038, BR-GRP-039, BR-GRP-040, BR-GRP-041, BR-GRP-042, BR-GRP-044, BR-GRP-045
- **Endpoints:** POST /api/v1/promotions/execute, GET /api/v1/promotions, GET /api/v1/promotions/{id}
- **Módulos:** promotions, beneficiaries, academic-tracking, risk
- **Documentación técnica y diagramas:** [detalle](docs/features/grading-promotion/promotion-execution.md)
- **Casos de uso:** [UC-094](docs/use-cases/grading-promotion/UC-094-execute-promotion.md), [UC-095](docs/use-cases/grading-promotion/UC-095-view-promotion-history.md)

#### Plan de mejora

- **Estado:** Implementado
- **Actores:** Administrador, Supervisor, Operador IES, Estudiante
- **Permisos:** `reports:view`
- **Reglas principales:** BR-GRP-043
- **Endpoints:** GET /api/v1/promotions/{id}/improvement-plan
- **Módulos:** promotions
- **Documentación técnica y diagramas:** [detalle](docs/features/grading-promotion/improvement-plan.md)
- **Casos de uso:** [UC-096](docs/use-cases/grading-promotion/UC-096-read-improvement-plan.md)

Diagrama UML de casos de uso del dominio: [grading-promotion.puml](docs/diagrams/use-cases/grading-promotion.puml).

### Autorreportes y bienestar

#### Banco y versiones del formulario

- **Estado:** Parcialmente implementado
- **Actores:** ADMIN
- **Permisos:** `self-report:configure`
- **Reglas principales:** BR-STS-001..005
- **Endpoints:** GET /api/v1/self-report-questions; GET /api/v1/self-report-questions/{id}; GET /api/v1/self-report-forms; GET /api/v1/self-report-forms/{id}; POST /api/v1/self-report-forms
- **Módulos:** self-reports
- **Documentación técnica y diagramas:** [detalle](docs/features/student-support/self-report-forms.md)
- **Casos de uso:** [UC-100](docs/use-cases/student-support/UC-100-browse-question-bank.md), [UC-101](docs/use-cases/student-support/UC-101-browse-form-versions.md), [UC-102](docs/use-cases/student-support/UC-102-publish-form-version.md)

#### Disponibilidad y envío del autorreporte

- **Estado:** Parcialmente implementado
- **Actores:** STUDENT
- **Permisos:** `self-report:fill`
- **Reglas principales:** BR-STS-006..013
- **Endpoints:** GET /api/v1/self-report-availability; POST /api/v1/self-reports
- **Módulos:** self-reports, academic-periods, beneficiaries, risk
- **Documentación técnica y diagramas:** [detalle](docs/features/student-support/self-report-submission.md)
- **Casos de uso:** [UC-103](docs/use-cases/student-support/UC-103-check-self-report-availability.md), [UC-104](docs/use-cases/student-support/UC-104-submit-self-report.md)

#### Consulta de autorreportes

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** `reports:view`
- **Reglas principales:** BR-STS-014..017
- **Endpoints:** GET /api/v1/self-reports; GET /api/v1/self-reports/{id}
- **Módulos:** self-reports, auth
- **Documentación técnica y diagramas:** [detalle](docs/features/student-support/self-report-queries.md)
- **Casos de uso:** [UC-105](docs/use-cases/student-support/UC-105-list-self-reports.md), [UC-106](docs/use-cases/student-support/UC-106-view-self-report.md)

#### Exportación de autorreportes

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR
- **Permisos:** `export`
- **Reglas principales:** BR-STS-018..021
- **Endpoints:** GET /api/v1/self-report-exports
- **Módulos:** self-reports
- **Documentación técnica y diagramas:** [detalle](docs/features/student-support/self-report-export.md)
- **Casos de uso:** [UC-107](docs/use-cases/student-support/UC-107-export-self-reports.md)

#### Frecuencia de bienestar

- **Estado:** Implementado
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `wellbeing:view; ies:configure`
- **Reglas principales:** BR-STS-030..033
- **Endpoints:** GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency; PATCH /api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency
- **Módulos:** wellbeing, academic-tracking
- **Documentación técnica y diagramas:** [detalle](docs/features/student-support/wellbeing-frequency.md)
- **Casos de uso:** [UC-110](docs/use-cases/student-support/UC-110-view-wellbeing-frequency.md), [UC-111](docs/use-cases/student-support/UC-111-configure-wellbeing-frequency.md)

#### Indicadores de bienestar y proyecto de vida

- **Estado:** Implementado
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `wellbeing:view; wellbeing:record`
- **Reglas principales:** BR-STS-040..047
- **Endpoints:** GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators; POST /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators; GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}; PATCH /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}; GET /api/v1/beneficiaries/{beneficiaryId}/wellbeing-indicators
- **Módulos:** wellbeing, academic-tracking
- **Documentación técnica y diagramas:** [detalle](docs/features/student-support/wellbeing-indicators.md)
- **Casos de uso:** [UC-112](docs/use-cases/student-support/UC-112-register-wellbeing-indicator.md), [UC-113](docs/use-cases/student-support/UC-113-correct-wellbeing-indicator.md), [UC-114](docs/use-cases/student-support/UC-114-list-record-indicators.md), [UC-115](docs/use-cases/student-support/UC-115-view-wellbeing-indicator.md), [UC-116](docs/use-cases/student-support/UC-116-view-wellbeing-history.md)

Diagrama UML de casos de uso del dominio: [student-support.puml](docs/diagrams/use-cases/student-support.puml).

### Condonación y evidencias

#### Catálogo de actividades de condonación

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** `plan:edit o plan:approve o plan:activities:record`
- **Reglas principales:** BR-CON-01
- **Endpoints:** GET /api/v1/condonation-plans/activity-catalog
- **Módulos:** condonation-plans
- **Documentación técnica y diagramas:** [detalle](docs/features/condonation/activity-catalog.md)
- **Casos de uso:** [UC-120](docs/use-cases/condonation/UC-120-list-activity-catalog.md)

#### Propuesta y consulta de planes de condonación

- **Estado:** Implementado
- **Actores:** IES_OPERATOR, STUDENT, ADMIN, SUPERVISOR
- **Permisos:** `plan:edit o plan:activities:record;plan:edit o plan:approve;plan:edit o plan:approve o plan:activities:record`
- **Reglas principales:** BR-CON-02;BR-CON-03;BR-CON-04;BR-CON-05;BR-CON-06;BR-CON-07;BR-CON-08;BR-CON-09
- **Endpoints:** POST /api/v1/condonation-plans;GET /api/v1/condonation-plans;GET /api/v1/condonation-plans/{id};PATCH /api/v1/condonation-plans/{id};GET /api/v1/condonation-plans/{id}/versions
- **Módulos:** condonation-plans;auth;academic-periods
- **Documentación técnica y diagramas:** [detalle](docs/features/condonation/plan-proposal.md)
- **Casos de uso:** [UC-121](docs/use-cases/condonation/UC-121-create-condonation-plan.md), [UC-122](docs/use-cases/condonation/UC-122-correct-condonation-plan.md), [UC-123](docs/use-cases/condonation/UC-123-list-condonation-plans.md), [UC-124](docs/use-cases/condonation/UC-124-get-condonation-plan.md), [UC-125](docs/use-cases/condonation/UC-125-list-plan-versions.md)

#### Envío y revisión de planes

- **Estado:** Implementado
- **Actores:** IES_OPERATOR, ADMIN, SUPERVISOR
- **Permisos:** `plan:approve;plan:edit`
- **Reglas principales:** BR-CON-05;BR-CON-10;BR-CON-11;BR-CON-12;BR-CON-13
- **Endpoints:** POST /api/v1/condonation-plans/{id}/submit;POST /api/v1/condonation-plans/{id}/review
- **Módulos:** condonation-plans
- **Documentación técnica y diagramas:** [detalle](docs/features/condonation/plan-review.md)
- **Casos de uso:** [UC-126](docs/use-cases/condonation/UC-126-submit-plan-for-review.md), [UC-127](docs/use-cases/condonation/UC-127-review-condonation-plan.md)

#### Ejecución, informe y evaluación del plan

- **Estado:** Parcialmente implementado (se registran ejecuciones pero no se pueden consultar, F-CON-07)
- **Actores:** IES_OPERATOR, STUDENT, ADMIN, SUPERVISOR
- **Permisos:** `plan:activities:record;plan:approve;plan:edit`
- **Reglas principales:** BR-CON-10;BR-CON-13;BR-CON-14;BR-CON-15;BR-CON-16;BR-CON-17
- **Endpoints:** POST /api/v1/condonation-plans/{id}/activities;POST /api/v1/condonation-plans/{id}/submit-report;POST /api/v1/condonation-plans/{id}/evaluate
- **Módulos:** condonation-plans
- **Documentación técnica y diagramas:** [detalle](docs/features/condonation/plan-execution-and-evaluation.md)
- **Casos de uso:** [UC-128](docs/use-cases/condonation/UC-128-record-plan-activity.md), [UC-129](docs/use-cases/condonation/UC-129-submit-activity-report.md), [UC-130](docs/use-cases/condonation/UC-130-evaluate-activity-report.md)

#### Cierre de condonación

- **Estado:** Parcialmente implementado (bloqueos sin salida, F-CON-03)
- **Actores:** ADMIN (emite); ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT (consultan)
- **Permisos:** `plan:approve (solo ADMIN);reports:view`
- **Reglas principales:** BR-CON-18;BR-CON-19;BR-CON-20;BR-CON-21
- **Endpoints:** POST /api/v1/condonation-plans/{id}/close;GET /api/v1/condonation-plans/{id}/closure
- **Módulos:** condonation-plans;beneficiaries
- **Documentación técnica y diagramas:** [detalle](docs/features/condonation/plan-closure.md)
- **Casos de uso:** [UC-131](docs/use-cases/condonation/UC-131-close-condonation.md), [UC-132](docs/use-cases/condonation/UC-132-read-closing-record.md)

#### Subida de evidencias

- **Estado:** Implementado (con filtros de contenido eludibles, F-CON-01 y F-CON-02)
- **Actores:** ADMIN, IES_OPERATOR, STUDENT
- **Permisos:** `evidence:upload`
- **Reglas principales:** BR-CON-22;BR-CON-23;BR-CON-24;BR-CON-25;BR-CON-26;BR-CON-27;BR-CON-30;BR-CON-32
- **Endpoints:** POST /api/v1/beneficiaries/{beneficiaryId}/evidences
- **Módulos:** evidences;storage;beneficiaries;ies;academic-periods
- **Documentación técnica y diagramas:** [detalle](docs/features/condonation/evidence-upload.md)
- **Casos de uso:** [UC-133](docs/use-cases/condonation/UC-133-upload-evidence.md)

#### Consulta y descarga de evidencias

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** `evidence:upload o plan:approve`
- **Reglas principales:** BR-CON-28;BR-CON-29;BR-CON-30;BR-CON-32
- **Endpoints:** GET /api/v1/beneficiaries/{beneficiaryId}/evidences;GET /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId};GET /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/file
- **Módulos:** evidences;storage
- **Documentación técnica y diagramas:** [detalle](docs/features/condonation/evidence-access.md)
- **Casos de uso:** [UC-134](docs/use-cases/condonation/UC-134-list-evidences.md), [UC-135](docs/use-cases/condonation/UC-135-get-evidence.md), [UC-136](docs/use-cases/condonation/UC-136-download-evidence-file.md)

#### Revisión de evidencias

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR
- **Permisos:** `plan:approve`
- **Reglas principales:** BR-CON-30;BR-CON-31
- **Endpoints:** PATCH /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/review
- **Módulos:** evidences
- **Documentación técnica y diagramas:** [detalle](docs/features/condonation/evidence-review.md)
- **Casos de uso:** [UC-137](docs/use-cases/condonation/UC-137-review-evidence.md)

#### Almacenamiento privado de archivos

- **Estado:** Implementado
- **Actores:** Sistema
- **Permisos:** `ninguno (interno)`
- **Reglas principales:** BR-CON-33;BR-CON-34
- **Endpoints:** -
- **Módulos:** storage;ies
- **Documentación técnica y diagramas:** [detalle](docs/features/condonation/file-storage.md)
- **Casos de uso:** [UC-138](docs/use-cases/condonation/UC-138-store-private-file.md)

Diagrama UML de casos de uso del dominio: [condonation.puml](docs/diagrams/use-cases/condonation.puml).

### Riesgo, alertas, tableros y reportes

#### Motor de cálculo de riesgo

- **Estado:** Implementado
- **Actores:** Sistema
- **Permisos:** `n/a (proceso interno)`
- **Reglas principales:** BR-MON-001..BR-MON-013
- **Endpoints:** -
- **Módulos:** risk
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/risk-engine.md)
- **Casos de uso:** [UC-140](docs/use-cases/monitoring/UC-140-calculate-risk-automatically.md)

#### Consulta, explicación y recálculo de riesgo

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** `reports:view, students:view, students:manage`
- **Reglas principales:** BR-MON-014..BR-MON-018
- **Endpoints:** GET /api/v1/beneficiaries/{beneficiaryId}/risk-assessments; GET /api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}; POST /api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}/recalculate; GET /api/v1/beneficiaries/{beneficiaryId}/risk-explanations
- **Módulos:** risk
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/risk-assessments.md)
- **Casos de uso:** [UC-141](docs/use-cases/monitoring/UC-141-recalculate-beneficiary-risk.md), [UC-142](docs/use-cases/monitoring/UC-142-view-risk-assessments.md), [UC-143](docs/use-cases/monitoring/UC-143-explain-risk-level.md)

#### Políticas de riesgo

- **Estado:** Implementado
- **Actores:** ADMIN, operador de BD (CLI)
- **Permisos:** `ies:configure`
- **Reglas principales:** BR-MON-019..BR-MON-022
- **Endpoints:** GET /api/v1/risk-policies/{scope}; PATCH /api/v1/risk-policies/{scope}
- **Módulos:** risk, risk-policy.ts
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/risk-policies.md)
- **Casos de uso:** [UC-144](docs/use-cases/monitoring/UC-144-view-risk-policy.md), [UC-145](docs/use-cases/monitoring/UC-145-configure-risk-policy.md)

#### Alertas y su ciclo de vida

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, Sistema
- **Permisos:** `students:view, students:manage`
- **Reglas principales:** BR-MON-023..BR-MON-030
- **Endpoints:** GET /api/v1/alerts; GET /api/v1/alerts/{id}/history; POST /api/v1/alerts/{id}/close
- **Módulos:** risk
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/alerts.md)
- **Casos de uso:** [UC-146](docs/use-cases/monitoring/UC-146-list-alerts.md), [UC-147](docs/use-cases/monitoring/UC-147-view-alert-history.md), [UC-148](docs/use-cases/monitoring/UC-148-close-alert.md), [UC-149](docs/use-cases/monitoring/UC-149-synchronize-risk-alert.md)

#### Barrido de registros faltantes

- **Estado:** Implementado
- **Actores:** Sistema
- **Permisos:** `n/a (proceso interno)`
- **Reglas principales:** BR-MON-031..BR-MON-036
- **Endpoints:** -
- **Módulos:** notifications
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/missing-record-alerts.md)
- **Casos de uso:** [UC-150](docs/use-cases/monitoring/UC-150-detect-missing-records.md)

#### Acciones sobre alertas

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR
- **Permisos:** `students:view, students:manage`
- **Reglas principales:** BR-MON-037..BR-MON-041
- **Endpoints:** GET /api/v1/alerts/{id}/actions; POST /api/v1/alerts/{id}/actions; PATCH /api/v1/alerts/{id}/actions/{actionId}; GET /api/v1/alert-actions
- **Módulos:** alert-actions
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/alert-actions.md)
- **Casos de uso:** [UC-151](docs/use-cases/monitoring/UC-151-list-alert-actions.md), [UC-152](docs/use-cases/monitoring/UC-152-add-alert-action.md), [UC-153](docs/use-cases/monitoring/UC-153-update-alert-action.md), [UC-154](docs/use-cases/monitoring/UC-154-view-action-board.md)

#### Notificaciones por correo y eventos

- **Estado:** Implementado
- **Actores:** Sistema
- **Permisos:** `n/a (proceso interno)`
- **Reglas principales:** BR-MON-042..BR-MON-046
- **Endpoints:** -
- **Módulos:** notifications, mail
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/notifications.md)
- **Casos de uso:** [UC-155](docs/use-cases/monitoring/UC-155-notify-new-alerts.md), [UC-156](docs/use-cases/monitoring/UC-156-remind-self-reports.md), [UC-157](docs/use-cases/monitoring/UC-157-notify-period-deadlines.md)

#### Semáforo de estudiantes

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR
- **Permisos:** `students:view`
- **Reglas principales:** BR-MON-047..BR-MON-048
- **Endpoints:** GET /api/v1/dashboard/students
- **Módulos:** risk
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/student-risk-board.md)
- **Casos de uso:** [UC-158](docs/use-cases/monitoring/UC-158-view-student-risk-board.md)

#### Analítica del tablero

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permisos:** `cualquier autenticado`
- **Reglas principales:** BR-MON-049..BR-MON-050
- **Endpoints:** GET /api/v1/dashboard/analytics
- **Módulos:** dashboard
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/dashboard-analytics.md)
- **Casos de uso:** [UC-159](docs/use-cases/monitoring/UC-159-view-dashboard-analytics.md)

#### Solicitud y descarga de informes

- **Estado:** Implementado
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR
- **Permisos:** `export`
- **Reglas principales:** BR-MON-051..BR-MON-054
- **Endpoints:** POST /api/v1/report-exports; GET /api/v1/report-exports; GET /api/v1/report-exports/{id}; GET /api/v1/report-exports/{id}/file
- **Módulos:** reports
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/report-exports.md)
- **Casos de uso:** [UC-160](docs/use-cases/monitoring/UC-160-request-report-export.md), [UC-161](docs/use-cases/monitoring/UC-161-view-report-exports.md), [UC-162](docs/use-cases/monitoring/UC-162-download-report.md)

#### Generación en segundo plano de informes XLSX

- **Estado:** Implementado
- **Actores:** Sistema
- **Permisos:** `n/a (proceso interno)`
- **Reglas principales:** BR-MON-055..BR-MON-060
- **Endpoints:** -
- **Módulos:** reports, common/utils
- **Documentación técnica y diagramas:** [detalle](docs/features/monitoring/report-generation.md)
- **Casos de uso:** [UC-163](docs/use-cases/monitoring/UC-163-generate-report-file.md), [UC-164](docs/use-cases/monitoring/UC-164-expire-report-files.md)

Diagrama UML de casos de uso del dominio: [monitoring.puml](docs/diagrams/use-cases/monitoring.puml).

## 4. Seguridad

Documentación completa en [docs/security](docs/security/README.md). No es una certificación ni afirma cumplimiento de ningún estándar.

| Tema                                                               | Lo implementado                                                                                                                                |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| [Autenticación](docs/security/authentication.md)                   | better-auth con correo y contraseña, sin registro público; JWT EdDSA de 10 minutos con `sub` y `sid`                                           |
| [Sesiones, tokens y cookies](docs/security/session-management.md)  | Sesión en base de datos comprobada en cada petición; cookies `HttpOnly` y `SameSite=Lax`                                                       |
| [Autorización](docs/security/authorization.md)                     | Denegada por defecto; permiso por ruta; rol leído de la base; alcance por IES y becario (404 fuera de alcance, salvo excepciones documentadas) |
| [Roles y permisos](docs/security/roles-permissions.md)             | Cuatro roles                                                                                                                                   |
| [Protección de endpoints](docs/security/endpoint-access-matrix.md) | 132 operaciones: 110 con permiso, 16 para cualquier autenticado y 6 públicas; además, rutas nativas `/api/auth/*`                              |
| CSRF                                                               | Doble envío; exentas las rutas de autenticación                                                                                                |
| CORS                                                               | Con credenciales, solo orígenes configurados; fuera de producción también `localhost`                                                          |
| Rate limiting                                                      | 100 peticiones por segundo por cuenta o IP, en memoria, y límites menores en rutas sensibles                                                   |
| Entradas                                                           | Zod en cuerpos, query y parámetros; SQL parametrizado                                                                                          |
| Secretos                                                           | Variables de entorno con validación parcial al arranque; gitleaks en CI                                                                        |
| Datos y archivos                                                   | Almacenamiento privado, verificación SHA-256 en descargas, saneado de la auditoría                                                             |
| Auditoría                                                          | `audit_logs` de solo inserción                                                                                                                 |
| Base de datos                                                      | Restricciones y triggers; un único usuario de base, sin RLS                                                                                    |
| Infraestructura                                                    | Helmet (CSP; HSTS en producción), imagen de ejecución sin root                                                                                 |
| Cadena de suministro                                               | `package-lock.json`, Gitleaks, Trivy y CodeQL                                                                                                  |

**Controles ausentes:** segundo factor, registro de eventos de autenticación y alertas, antimalware, cuotas de almacenamiento, rotación de claves, roles de base de datos separados. El cifrado en reposo y la terminación TLS dependen del despliegue y están **pendientes de verificación**.

**Riesgos conocidos más relevantes:** las rutas nativas `/api/auth/*` quedan fuera de los controles de NestJS; restablecer la contraseña no cierra sesiones (F-IAM-003); el login no tiene bloqueo (F-IAM-004). Inventario, severidad y recomendaciones (no implementadas) en [security-findings.md](docs/security/security-findings.md); [modelo de amenazas](docs/security/threat-model.md) y [matriz de controles](docs/security/security-controls.md).

## 5. Catálogo de rutas HTTP

Todo cuelga de `/api/v1` (prefijo `api`, versión en la URI) salvo `GET /health`. Autenticación y autorización son globales: una ruta es pública solo si se declara. Las escrituras exigen además token CSRF, salvo las de autenticación. better-auth atiende rutas propias en `/api/auth/*`, fuera de esta tabla. Contrato: [openapi.json](docs/openapi.json); convenciones: [conventions.md](docs/api/conventions.md); errores: [errors.md](docs/api/errors.md).

### Identidad y acceso

| Método | Endpoint                       | Descripción            | Autenticación    | Permiso · Roles               | Documentación                                                                           |
| ------ | ------------------------------ | ---------------------- | ---------------- | ----------------------------- | --------------------------------------------------------------------------------------- |
| POST   | `/api/v1/auth/login`           | Iniciar sesión         | Pública          | público · cualquiera          | [ver](docs/features/identity-access/session-authentication.md#post-apiv1authlogin)      |
| POST   | `/api/v1/auth/refresh`         | Emitir JWT             | Cookie de sesión | público · cualquiera          | [ver](docs/features/identity-access/session-authentication.md#post-apiv1authrefresh)    |
| POST   | `/api/v1/auth/logout`          | Cerrar sesión          | Cookie de sesión | público · cualquiera          | [ver](docs/features/identity-access/session-authentication.md#post-apiv1authlogout)     |
| GET    | `/api/v1/auth/me`              | Usuario actual         | JWT + sesión     | cualquier autenticado · todos | [ver](docs/features/identity-access/access-control.md#get-apiv1authme)                  |
| POST   | `/api/v1/auth/forgot-password` | Solicitar recuperación | Pública          | público · cualquiera          | [ver](docs/features/identity-access/password-recovery.md#post-apiv1authforgot-password) |
| POST   | `/api/v1/auth/reset-password`  | Restablecer contraseña | Pública          | público · cualquiera          | [ver](docs/features/identity-access/password-recovery.md#post-apiv1authreset-password)  |
| POST   | `/api/v1/users`                | Crear usuario          | JWT + sesión     | users:manage · ADMIN          | [ver](docs/features/identity-access/user-management.md#post-apiv1users)                 |
| GET    | `/api/v1/users`                | Listar usuarios        | JWT + sesión     | users:manage · ADMIN          | [ver](docs/features/identity-access/user-management.md#get-apiv1users)                  |
| GET    | `/api/v1/users/{id}`           | Consultar usuario      | JWT + sesión     | users:manage · ADMIN          | [ver](docs/features/identity-access/user-management.md#get-apiv1usersid)                |
| PATCH  | `/api/v1/users/{id}`           | Actualizar usuario     | JWT + sesión     | users:manage · ADMIN          | [ver](docs/features/identity-access/user-management.md#patch-apiv1usersid)              |
| PATCH  | `/api/v1/users/{id}/status`    | Cambiar estado         | JWT + sesión     | users:manage · ADMIN          | [ver](docs/features/identity-access/user-management.md#patch-apiv1usersidstatus)        |
| GET    | `/api/v1/audit-entries`        | Consultar bitácora     | JWT + sesión     | audit-log:view · ADMIN        | [ver](docs/features/identity-access/audit-log.md#get-apiv1audit-entries)                |

### Instituciones, programas y periodos

| Método | Endpoint                                                          | Descripción                    | Autenticación | Permiso · Roles                                                  | Documentación                                                                                                            |
| ------ | ----------------------------------------------------------------- | ------------------------------ | ------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| POST   | `/api/v1/ies`                                                     | Registrar IES                  | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/institutions/ies-registration.md#post-apiv1ies)                                                      |
| GET    | `/api/v1/ies`                                                     | Listar IES                     | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/institutions/ies-query.md#get-apiv1ies)                                                              |
| GET    | `/api/v1/ies/{id}`                                                | Obtener IES                    | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/institutions/ies-query.md#get-apiv1iesid)                                                            |
| PATCH  | `/api/v1/ies/{id}`                                                | Actualizar IES y estado        | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/institutions/ies-update.md#patch-apiv1iesid)                                                         |
| GET    | `/api/v1/programs`                                                | Listar programas               | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/institutions/program-query.md#get-apiv1programs)                                                     |
| GET    | `/api/v1/programs/{id}`                                           | Obtener programa               | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/institutions/program-query.md#get-apiv1programsid)                                                   |
| GET    | `/api/v1/program-stats`                                           | Totales de programas           | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/institutions/program-query.md#get-apiv1program-stats)                                                |
| POST   | `/api/v1/programs`                                                | Registrar programa             | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/institutions/program-management.md#post-apiv1programs)                                               |
| PATCH  | `/api/v1/programs/{id}`                                           | Editar programa                | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/institutions/program-management.md#patch-apiv1programsid)                                            |
| PATCH  | `/api/v1/programs/{id}/status`                                    | Cambiar estado de programa     | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/institutions/program-management.md#patch-apiv1programsidstatus)                                      |
| POST   | `/api/v1/academic-periods`                                        | Registrar periodo              | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/institutions/academic-period-management.md#post-apiv1academic-periods)                               |
| PATCH  | `/api/v1/academic-periods/{id}`                                   | Editar periodo                 | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/institutions/academic-period-management.md#patch-apiv1academic-periodsid)                            |
| GET    | `/api/v1/academic-periods`                                        | Listar periodos                | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/institutions/academic-period-query.md#get-apiv1academic-periods)                                     |
| GET    | `/api/v1/academic-periods/{id}`                                   | Obtener periodo                | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/institutions/academic-period-query.md#get-apiv1academic-periodsid)                                   |
| GET    | `/api/v1/academic-periods/{periodId}/ies`                         | Listar configuraciones por IES | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/institutions/academic-period-query.md#get-apiv1academic-periodsperiodidies)                          |
| GET    | `/api/v1/academic-periods/{periodId}/ies/{iesId}`                 | Configuración de una IES       | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/institutions/academic-period-query.md#get-apiv1academic-periodsperiodidiesiesid)                     |
| POST   | `/api/v1/academic-periods/{id}/open`                              | Abrir periodo                  | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/institutions/academic-period-lifecycle.md#post-apiv1academic-periodsidopen)                          |
| POST   | `/api/v1/academic-periods/{id}/close`                             | Cerrar periodo                 | JWT + sesión  | period-closure:approve · ADMIN                                   | [ver](docs/features/institutions/academic-period-lifecycle.md#post-apiv1academic-periodsidclose)                         |
| POST   | `/api/v1/academic-periods/{id}/reopen`                            | Reabrir periodo                | JWT + sesión  | period:reopen · ADMIN                                            | [ver](docs/features/institutions/academic-period-lifecycle.md#post-apiv1academic-periodsidreopen)                        |
| POST   | `/api/v1/academic-periods/{periodId}/ies/{iesId}/extend-deadline` | Prorrogar plazo                | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/institutions/period-deadline-extension.md#post-apiv1academic-periodsperiodidiesiesidextend-deadline) |
| POST   | `/api/v1/academic-periods/{periodId}/ies/{iesId}/request-closure` | Solicitar cierre               | JWT + sesión  | period-closure:request · IES_OPERATOR                            | [ver](docs/features/institutions/period-ies-closure.md#post-apiv1academic-periodsperiodidiesiesidrequest-closure)        |
| POST   | `/api/v1/academic-periods/{periodId}/ies/{iesId}/close`           | Aprobar cierre                 | JWT + sesión  | period-closure:approve · ADMIN                                   | [ver](docs/features/institutions/period-ies-closure.md#post-apiv1academic-periodsperiodidiesiesidclose)                  |
| POST   | `/api/v1/academic-periods/{periodId}/ies/{iesId}/reject-closure`  | Rechazar cierre                | JWT + sesión  | period-closure:approve · ADMIN                                   | [ver](docs/features/institutions/period-ies-closure.md#post-apiv1academic-periodsperiodidiesiesidreject-closure)         |

### Beneficiarios

| Método | Endpoint                                | Descripción                           | Autenticación | Permiso · Roles                                                                      | Documentación                                                                           |
| ------ | --------------------------------------- | ------------------------------------- | ------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| POST   | `/api/v1/beneficiaries`                 | Registrar beneficiario                | JWT + sesión  | students:manage · ADMIN, IES_OPERATOR                                                | [ver](docs/features/beneficiaries/registration.md#post-apiv1beneficiaries)              |
| GET    | `/api/v1/beneficiaries`                 | Listar beneficiarios                  | JWT + sesión  | students:view · ADMIN, SUPERVISOR, IES_OPERATOR                                      | [ver](docs/features/beneficiaries/search-and-detail.md#get-apiv1beneficiaries)          |
| GET    | `/api/v1/beneficiaries/{id}`            | Detalle de beneficiario               | JWT + sesión  | students:view · ADMIN, SUPERVISOR, IES_OPERATOR                                      | [ver](docs/features/beneficiaries/search-and-detail.md#get-apiv1beneficiariesid)        |
| PATCH  | `/api/v1/beneficiaries/{id}`            | Actualizar datos o corregir matricula | JWT + sesión  | students:manage · ADMIN, IES_OPERATOR (matricula solo ADMIN)                         | [ver](docs/features/beneficiaries/update.md#patch-apiv1beneficiariesid)                 |
| PATCH  | `/api/v1/beneficiaries/{id}/status`     | Cambiar estado                        | JWT + sesión  | students:manage o benefit:reverse · ADMIN, IES_OPERATOR, SUPERVISOR (solo reversion) | [ver](docs/features/beneficiaries/status-lifecycle.md#patch-apiv1beneficiariesidstatus) |
| POST   | `/api/v1/beneficiaries/import/validate` | Revisar libro XLSX                    | JWT + sesión  | students:manage · ADMIN, IES_OPERATOR                                                | [ver](docs/features/beneficiaries/bulk-import.md#post-apiv1beneficiariesimportvalidate) |
| POST   | `/api/v1/beneficiaries/import`          | Importar libro XLSX                   | JWT + sesión  | students:manage · ADMIN, IES_OPERATOR                                                | [ver](docs/features/beneficiaries/bulk-import.md#post-apiv1beneficiariesimport)         |

### Seguimiento académico

| Método | Endpoint                                                            | Descripción                      | Autenticación | Permiso · Roles                                                                                             | Documentación                                                                          |
| ------ | ------------------------------------------------------------------- | -------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| GET    | `/api/v1/tracking-records`                                          | Listado consolidado              | JWT + sesión  | tracking-record:create \| tracking-record:review \| reports:view · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/academic-tracking/record-query.md#get-tracking-records)            |
| POST   | `/api/v1/tracking-records`                                          | Abrir ficha                      | JWT + sesión  | tracking-record:create · IES_OPERATOR                                                                       | [ver](docs/features/academic-tracking/record-creation.md#post-tracking-records)        |
| GET    | `/api/v1/tracking-records/{id}`                                     | Ficha por id                     | JWT + sesión  | tracking-record:create \| tracking-record:review \| reports:view · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/academic-tracking/record-query.md#get-tracking-record)             |
| GET    | `/api/v1/beneficiaries/{beneficiaryId}/tracking-records/{periodId}` | Ficha por beneficiario y periodo | JWT + sesión  | tracking-record:create \| tracking-record:review \| reports:view · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/academic-tracking/record-query.md#get-record-by-period)            |
| POST   | `/api/v1/tracking-records/{id}/cutoff-grades`                       | Registrar nota                   | JWT + sesión  | tracking-record:create · IES_OPERATOR                                                                       | [ver](docs/features/academic-tracking/cutoff-grades.md#post-cutoff-grades)             |
| PATCH  | `/api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}`            | Corregir nota                    | JWT + sesión  | tracking-record:create · IES_OPERATOR                                                                       | [ver](docs/features/academic-tracking/cutoff-correction-history.md#patch-cutoff-grade) |
| GET    | `/api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}/history`    | Historial de nota                | JWT + sesión  | tracking-record:create \| tracking-record:review \| reports:view · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/academic-tracking/cutoff-correction-history.md#get-cutoff-history) |
| PATCH  | `/api/v1/tracking-records/{id}/metrics`                             | Métricas e inglés                | JWT + sesión  | tracking-record:create · IES_OPERATOR                                                                       | [ver](docs/features/academic-tracking/metrics-english.md#patch-metrics)                |
| POST   | `/api/v1/tracking-records/{id}/request-closure`                     | Solicitar cierre                 | JWT + sesión  | tracking-record:create · IES_OPERATOR                                                                       | [ver](docs/features/academic-tracking/closure-workflow.md#post-request-closure)        |
| POST   | `/api/v1/tracking-records/{id}/close`                               | Aprobar y cerrar                 | JWT + sesión  | tracking-record:review · ADMIN                                                                              | [ver](docs/features/academic-tracking/closure-workflow.md#post-close)                  |
| POST   | `/api/v1/tracking-records/{id}/return-for-correction`               | Devolver para corrección         | JWT + sesión  | tracking-record:review · ADMIN                                                                              | [ver](docs/features/academic-tracking/closure-workflow.md#post-return)                 |

### Modelos de calificación y promoción

| Método | Endpoint                                             | Descripción              | Autenticación | Permiso · Roles                                                                                                          | Documentación                                                                      |
| ------ | ---------------------------------------------------- | ------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| GET    | `/api/v1/grading-model-templates`                    | Plantillas de modelos    | JWT + sesión  | grading-model:configure · ADMIN,IES_OPERATOR                                                                             | [ver](docs/features/grading-promotion/grading-model-catalog.md#contrato-de-api)    |
| POST   | `/api/v1/grading-models`                             | Crear modelo             | JWT + sesión  | grading-model:configure · ADMIN                                                                                          | [ver](docs/features/grading-promotion/grading-model-catalog.md#contrato-de-api)    |
| GET    | `/api/v1/grading-models`                             | Listar modelos           | JWT + sesión  | cualquier autenticado · ADMIN,SUPERVISOR,IES_OPERATOR,STUDENT                                                            | [ver](docs/features/grading-promotion/grading-model-catalog.md#contrato-de-api)    |
| GET    | `/api/v1/grading-models/{id}`                        | Detalle de modelo        | JWT + sesión  | cualquier autenticado · ADMIN,SUPERVISOR,IES_OPERATOR,STUDENT                                                            | [ver](docs/features/grading-promotion/grading-model-catalog.md#contrato-de-api)    |
| GET    | `/api/v1/grading-model-versions/{id}`                | Detalle de versión       | JWT + sesión  | cualquier autenticado · ADMIN,SUPERVISOR,IES_OPERATOR,STUDENT                                                            | [ver](docs/features/grading-promotion/grading-model-catalog.md#contrato-de-api)    |
| PATCH  | `/api/v1/grading-model-versions/{id}`                | Editar borrador          | JWT + sesión  | grading-model:configure · ADMIN                                                                                          | [ver](docs/features/grading-promotion/grading-model-versioning.md#contrato-de-api) |
| POST   | `/api/v1/grading-model-versions/{id}/publish`        | Publicar versión         | JWT + sesión  | grading-model:configure · ADMIN                                                                                          | [ver](docs/features/grading-promotion/grading-model-versioning.md#contrato-de-api) |
| POST   | `/api/v1/grading-model-versions`                     | Nueva revisión           | JWT + sesión  | grading-model:configure · ADMIN                                                                                          | [ver](docs/features/grading-promotion/grading-model-versioning.md#contrato-de-api) |
| POST   | `/api/v1/ies/{iesId}/grading-model-assignments`      | Asignar versión          | JWT + sesión  | grading-model:configure · ADMIN,IES_OPERATOR (delegado)                                                                  | [ver](docs/features/grading-promotion/grading-model-assignment.md#contrato-de-api) |
| GET    | `/api/v1/ies/{iesId}/grading-model-assignments`      | Listar asignaciones      | JWT + sesión  | cualquier autenticado (alcance IES) · ADMIN,SUPERVISOR,IES_OPERATOR                                                      | [ver](docs/features/grading-promotion/grading-model-assignment.md#contrato-de-api) |
| GET    | `/api/v1/ies/{iesId}/grading-model-assignments/{id}` | Detalle de asignación    | JWT + sesión  | cualquier autenticado (alcance IES) · ADMIN,SUPERVISOR,IES_OPERATOR                                                      | [ver](docs/features/grading-promotion/grading-model-assignment.md#contrato-de-api) |
| POST   | `/api/v1/promotion-evaluations`                      | Evaluar promoción        | JWT + sesión  | promotion:run · ADMIN,IES_OPERATOR                                                                                       | [ver](docs/features/grading-promotion/promotion-evaluation.md#contrato-de-api)     |
| GET    | `/api/v1/promotion-evaluations`                      | Listar evaluaciones      | JWT + sesión  | promotion:run \| promotion:approve-exception \| reports:view · ADMIN,SUPERVISOR,IES_OPERATOR,STUDENT (estudiante: vacío) | [ver](docs/features/grading-promotion/promotion-evaluation.md#contrato-de-api)     |
| GET    | `/api/v1/promotion-evaluations/{id}`                 | Detalle de evaluación    | JWT + sesión  | promotion:run \| promotion:approve-exception \| reports:view · ADMIN,SUPERVISOR,IES_OPERATOR                             | [ver](docs/features/grading-promotion/promotion-evaluation.md#contrato-de-api)     |
| PATCH  | `/api/v1/promotion-evaluations/{id}/adjustment`      | Ajustar clasificación    | JWT + sesión  | promotion:run · ADMIN,IES_OPERATOR                                                                                       | [ver](docs/features/grading-promotion/promotion-evaluation.md#contrato-de-api)     |
| POST   | `/api/v1/promotion-exceptions`                       | Solicitar excepción      | JWT + sesión  | promotion:run · ADMIN,IES_OPERATOR                                                                                       | [ver](docs/features/grading-promotion/promotion-exceptions.md#contrato-de-api)     |
| GET    | `/api/v1/promotion-exceptions`                       | Listar excepciones       | JWT + sesión  | promotion:run \| promotion:approve-exception \| reports:view · ADMIN,SUPERVISOR,IES_OPERATOR,STUDENT (estudiante: vacío) | [ver](docs/features/grading-promotion/promotion-exceptions.md#contrato-de-api)     |
| GET    | `/api/v1/promotion-exceptions/{id}`                  | Detalle de excepción     | JWT + sesión  | promotion:run \| promotion:approve-exception \| reports:view · ADMIN,SUPERVISOR,IES_OPERATOR                             | [ver](docs/features/grading-promotion/promotion-exceptions.md#contrato-de-api)     |
| POST   | `/api/v1/promotion-exceptions/{id}/approve`          | Aprobar excepción        | JWT + sesión  | promotion:approve-exception · ADMIN                                                                                      | [ver](docs/features/grading-promotion/promotion-exceptions.md#contrato-de-api)     |
| POST   | `/api/v1/promotion-exceptions/{id}/reject`           | Rechazar excepción       | JWT + sesión  | promotion:approve-exception · ADMIN                                                                                      | [ver](docs/features/grading-promotion/promotion-exceptions.md#contrato-de-api)     |
| POST   | `/api/v1/promotions/execute`                         | Ejecutar promoción       | JWT + sesión  | promotion:run · ADMIN,IES_OPERATOR                                                                                       | [ver](docs/features/grading-promotion/promotion-execution.md#contrato-de-api)      |
| GET    | `/api/v1/promotions`                                 | Historial de promociones | JWT + sesión  | promotion:run \| promotion:approve-exception \| reports:view · ADMIN,SUPERVISOR,IES_OPERATOR,STUDENT                     | [ver](docs/features/grading-promotion/promotion-execution.md#contrato-de-api)      |
| GET    | `/api/v1/promotions/{id}/improvement-plan`           | Plan de mejora           | JWT + sesión  | reports:view · ADMIN,SUPERVISOR,IES_OPERATOR,STUDENT                                                                     | [ver](docs/features/grading-promotion/improvement-plan.md#contrato-de-api)         |
| GET    | `/api/v1/promotions/{id}`                            | Detalle de promoción     | JWT + sesión  | promotion:run \| promotion:approve-exception \| reports:view · ADMIN,SUPERVISOR,IES_OPERATOR,STUDENT                     | [ver](docs/features/grading-promotion/promotion-execution.md#contrato-de-api)      |

### Autorreportes y bienestar

| Método | Endpoint                                                                         | Descripción               | Autenticación | Permiso · Roles                                         | Documentación                                                                                                                           |
| ------ | -------------------------------------------------------------------------------- | ------------------------- | ------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/self-report-questions`                                                  | Listar banco de preguntas | JWT + sesión  | self-report:configure · ADMIN                           | [ver](docs/features/student-support/self-report-forms.md#get-apiv1self-report-questions)                                                |
| GET    | `/api/v1/self-report-questions/{id}`                                             | Consultar pregunta        | JWT + sesión  | self-report:configure · ADMIN                           | [ver](docs/features/student-support/self-report-forms.md#get-apiv1self-report-questionsid)                                              |
| GET    | `/api/v1/self-report-forms`                                                      | Listar versiones          | JWT + sesión  | self-report:configure · ADMIN                           | [ver](docs/features/student-support/self-report-forms.md#get-apiv1self-report-forms)                                                    |
| GET    | `/api/v1/self-report-forms/{id}`                                                 | Consultar versión         | JWT + sesión  | self-report:configure · ADMIN                           | [ver](docs/features/student-support/self-report-forms.md#get-apiv1self-report-formsid)                                                  |
| POST   | `/api/v1/self-report-forms`                                                      | Publicar versión          | JWT + sesión  | self-report:configure · ADMIN                           | [ver](docs/features/student-support/self-report-forms.md#post-apiv1self-report-forms)                                                   |
| GET    | `/api/v1/self-report-availability`                                               | Disponibilidad            | JWT + sesión  | self-report:fill · STUDENT                              | [ver](docs/features/student-support/self-report-submission.md#get-apiv1self-report-availability)                                        |
| POST   | `/api/v1/self-reports`                                                           | Enviar autorreporte       | JWT + sesión  | self-report:fill · STUDENT                              | [ver](docs/features/student-support/self-report-submission.md#post-apiv1self-reports)                                                   |
| GET    | `/api/v1/self-reports`                                                           | Listar autorreportes      | JWT + sesión  | reports:view · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/student-support/self-report-queries.md#get-apiv1self-reports)                                                       |
| GET    | `/api/v1/self-reports/{id}`                                                      | Detalle                   | JWT + sesión  | reports:view · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/student-support/self-report-queries.md#get-apiv1self-reportsid)                                                     |
| GET    | `/api/v1/self-report-exports`                                                    | Exportar XLSX             | JWT + sesión  | export · ADMIN, SUPERVISOR, IES_OPERATOR                | [ver](docs/features/student-support/self-report-export.md#get-apiv1self-report-exports)                                                 |
| GET    | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency`                | Consultar frecuencia      | JWT + sesión  | wellbeing:view · ADMIN, IES_OPERATOR                    | [ver](docs/features/student-support/wellbeing-frequency.md#get-apiv1tracking-recordstrackingrecordidwellbeing-frequency)                |
| PATCH  | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency`                | Configurar frecuencia     | JWT + sesión  | ies:configure · ADMIN                                   | [ver](docs/features/student-support/wellbeing-frequency.md#patch-apiv1tracking-recordstrackingrecordidwellbeing-frequency)              |
| GET    | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators`               | Listar indicadores        | JWT + sesión  | wellbeing:view · ADMIN, IES_OPERATOR                    | [ver](docs/features/student-support/wellbeing-indicators.md#get-apiv1tracking-recordstrackingrecordidwellbeing-indicators)              |
| POST   | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators`               | Registrar indicador       | JWT + sesión  | wellbeing:record · IES_OPERATOR                         | [ver](docs/features/student-support/wellbeing-indicators.md#post-apiv1tracking-recordstrackingrecordidwellbeing-indicators)             |
| GET    | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}` | Ver indicador             | JWT + sesión  | wellbeing:view · ADMIN, IES_OPERATOR                    | [ver](docs/features/student-support/wellbeing-indicators.md#get-apiv1tracking-recordstrackingrecordidwellbeing-indicatorsindicatorid)   |
| PATCH  | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}` | Corregir indicador        | JWT + sesión  | wellbeing:record · IES_OPERATOR                         | [ver](docs/features/student-support/wellbeing-indicators.md#patch-apiv1tracking-recordstrackingrecordidwellbeing-indicatorsindicatorid) |
| GET    | `/api/v1/beneficiaries/{beneficiaryId}/wellbeing-indicators`                     | Historial de bienestar    | JWT + sesión  | wellbeing:view · ADMIN, IES_OPERATOR                    | [ver](docs/features/student-support/wellbeing-indicators.md#get-apiv1beneficiariesbeneficiaryidwellbeing-indicators)                    |

### Condonación y evidencias

| Método | Endpoint                                                              | Descripción                                  | Autenticación | Permiso · Roles                                                                              | Documentación                                                                                                      |
| ------ | --------------------------------------------------------------------- | -------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/v1/condonation-plans/activity-catalog`                          | Listar actividades activas del catálogo      | JWT + sesión  | plan:edit o plan:approve o plan:activities:record · IES_OPERATOR, ADMIN, SUPERVISOR, STUDENT | [ver](docs/features/condonation/activity-catalog.md#get-apiv1condonation-plansactivity-catalog)                    |
| POST   | `/api/v1/condonation-plans`                                           | Crear plan de condonación en borrador        | JWT + sesión  | plan:edit o plan:activities:record · IES_OPERATOR, STUDENT                                   | [ver](docs/features/condonation/plan-proposal.md#post-apiv1condonation-plans)                                      |
| GET    | `/api/v1/condonation-plans`                                           | Listar planes del alcance del usuario        | JWT + sesión  | plan:edit o plan:approve o plan:activities:record · IES_OPERATOR, ADMIN, SUPERVISOR, STUDENT | [ver](docs/features/condonation/plan-proposal.md#get-apiv1condonation-plans)                                       |
| GET    | `/api/v1/condonation-plans/{id}`                                      | Obtener el detalle de un plan                | JWT + sesión  | plan:edit o plan:approve o plan:activities:record · IES_OPERATOR, ADMIN, SUPERVISOR, STUDENT | [ver](docs/features/condonation/plan-proposal.md#get-apiv1condonation-plansid)                                     |
| PATCH  | `/api/v1/condonation-plans/{id}`                                      | Corregir un plan DRAFT o REJECTED            | JWT + sesión  | plan:edit o plan:activities:record · IES_OPERATOR, STUDENT                                   | [ver](docs/features/condonation/plan-proposal.md#patch-apiv1condonation-plansid)                                   |
| GET    | `/api/v1/condonation-plans/{id}/versions`                             | Listar versiones enviadas a revisión         | JWT + sesión  | plan:edit o plan:approve · IES_OPERATOR, ADMIN, SUPERVISOR                                   | [ver](docs/features/condonation/plan-proposal.md#get-apiv1condonation-plansidversions)                             |
| POST   | `/api/v1/condonation-plans/{id}/submit`                               | Enviar un plan a revisión                    | JWT + sesión  | plan:edit · IES_OPERATOR                                                                     | [ver](docs/features/condonation/plan-review.md#post-apiv1condonation-plansidsubmit)                                |
| POST   | `/api/v1/condonation-plans/{id}/review`                               | Aprobar o rechazar un plan                   | JWT + sesión  | plan:approve · ADMIN, SUPERVISOR                                                             | [ver](docs/features/condonation/plan-review.md#post-apiv1condonation-plansidreview)                                |
| POST   | `/api/v1/condonation-plans/{id}/activities`                           | Registrar una actividad ejecutada            | JWT + sesión  | plan:activities:record · IES_OPERATOR, STUDENT                                               | [ver](docs/features/condonation/plan-execution-and-evaluation.md#post-apiv1condonation-plansidactivities)          |
| POST   | `/api/v1/condonation-plans/{id}/submit-report`                        | Presentar el informe de actividades          | JWT + sesión  | plan:edit · IES_OPERATOR                                                                     | [ver](docs/features/condonation/plan-execution-and-evaluation.md#post-apiv1condonation-plansidsubmit-report)       |
| POST   | `/api/v1/condonation-plans/{id}/evaluate`                             | Evaluar el informe del plan                  | JWT + sesión  | plan:approve · ADMIN, SUPERVISOR                                                             | [ver](docs/features/condonation/plan-execution-and-evaluation.md#post-apiv1condonation-plansidevaluate)            |
| POST   | `/api/v1/condonation-plans/{id}/close`                                | Certificar requisitos y condonar al graduado | JWT + sesión  | plan:approve (solo ADMIN) · ADMIN                                                            | [ver](docs/features/condonation/plan-closure.md#post-apiv1condonation-plansidclose)                                |
| GET    | `/api/v1/condonation-plans/{id}/closure`                              | Leer la constancia de cierre                 | JWT + sesión  | reports:view · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT                                      | [ver](docs/features/condonation/plan-closure.md#get-apiv1condonation-plansidclosure)                               |
| POST   | `/api/v1/beneficiaries/{beneficiaryId}/evidences`                     | Subir un archivo de evidencia                | JWT + sesión  | evidence:upload · ADMIN, IES_OPERATOR, STUDENT                                               | [ver](docs/features/condonation/evidence-upload.md#post-apiv1beneficiariesbeneficiaryidevidences)                  |
| GET    | `/api/v1/beneficiaries/{beneficiaryId}/evidences`                     | Listar evidencias de un beneficiario         | JWT + sesión  | evidence:upload o plan:approve · ADMIN, IES_OPERATOR, STUDENT, SUPERVISOR                    | [ver](docs/features/condonation/evidence-access.md#get-apiv1beneficiariesbeneficiaryidevidences)                   |
| GET    | `/api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}`        | Obtener los datos de una evidencia           | JWT + sesión  | evidence:upload o plan:approve · ADMIN, IES_OPERATOR, STUDENT, SUPERVISOR                    | [ver](docs/features/condonation/evidence-access.md#get-apiv1beneficiariesbeneficiaryidevidencesevidenceid)         |
| GET    | `/api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/file`   | Descargar el archivo de una evidencia        | JWT + sesión  | evidence:upload o plan:approve · ADMIN, IES_OPERATOR, STUDENT, SUPERVISOR                    | [ver](docs/features/condonation/evidence-access.md#get-apiv1beneficiariesbeneficiaryidevidencesevidenceidfile)     |
| PATCH  | `/api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/review` | Aceptar o rechazar una evidencia             | JWT + sesión  | plan:approve · ADMIN, SUPERVISOR                                                             | [ver](docs/features/condonation/evidence-review.md#patch-apiv1beneficiariesbeneficiaryidevidencesevidenceidreview) |

### Riesgo, alertas, tableros y reportes

| Método | Endpoint                                                                        | Descripción                                  | Autenticación | Permiso · Roles                                                  | Documentación                                                        |
| ------ | ------------------------------------------------------------------------------- | -------------------------------------------- | ------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------- |
| GET    | `/api/v1/beneficiaries/{beneficiaryId}/risk-assessments`                        | Historial paginado de evaluaciones de riesgo | JWT + sesión  | reports:view · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT          | [ver](docs/features/monitoring/risk-assessments.md#get-historial)    |
| GET    | `/api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}`             | Niveles vigentes por dimensión en un periodo | JWT + sesión  | reports:view · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT          | [ver](docs/features/monitoring/risk-assessments.md#get-vigentes)     |
| POST   | `/api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}/recalculate` | Recálculo manual con motivo                  | JWT + sesión  | students:manage · ADMIN, IES_OPERATOR                            | [ver](docs/features/monitoring/risk-assessments.md#post-recalculate) |
| GET    | `/api/v1/beneficiaries/{beneficiaryId}/risk-explanations`                       | Explicación del último cálculo de un periodo | JWT + sesión  | students:view · ADMIN, SUPERVISOR, IES_OPERATOR                  | [ver](docs/features/monitoring/risk-assessments.md#get-explicacion)  |
| GET    | `/api/v1/risk-policies/{scope}`                                                 | Leer reglas base y políticas                 | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/monitoring/risk-policies.md#get-politica)        |
| PATCH  | `/api/v1/risk-policies/{scope}`                                                 | Configurar política global o de una IES      | JWT + sesión  | ies:configure · ADMIN                                            | [ver](docs/features/monitoring/risk-policies.md#patch-politica)      |
| GET    | `/api/v1/alerts`                                                                | Listar alertas                               | JWT + sesión  | students:view · ADMIN, SUPERVISOR, IES_OPERATOR                  | [ver](docs/features/monitoring/alerts.md#get-alerts)                 |
| GET    | `/api/v1/alerts/{id}/history`                                                   | Historial de una alerta                      | JWT + sesión  | students:view · ADMIN, SUPERVISOR, IES_OPERATOR                  | [ver](docs/features/monitoring/alerts.md#get-history)                |
| POST   | `/api/v1/alerts/{id}/close`                                                     | Cerrar una alerta                            | JWT + sesión  | students:manage · ADMIN, IES_OPERATOR                            | [ver](docs/features/monitoring/alerts.md#post-close)                 |
| GET    | `/api/v1/alerts/{id}/actions`                                                   | Listar acciones de una alerta                | JWT + sesión  | students:view · ADMIN, SUPERVISOR, IES_OPERATOR                  | [ver](docs/features/monitoring/alert-actions.md#get-acciones)        |
| POST   | `/api/v1/alerts/{id}/actions`                                                   | Registrar acción en una alerta abierta       | JWT + sesión  | students:manage · ADMIN, IES_OPERATOR                            | [ver](docs/features/monitoring/alert-actions.md#post-accion)         |
| PATCH  | `/api/v1/alerts/{id}/actions/{actionId}`                                        | Actualizar, completar o reabrir una acción   | JWT + sesión  | students:manage · ADMIN, IES_OPERATOR                            | [ver](docs/features/monitoring/alert-actions.md#patch-accion)        |
| GET    | `/api/v1/alert-actions`                                                         | Tablero de acciones de seguimiento           | JWT + sesión  | students:view · ADMIN, SUPERVISOR, IES_OPERATOR                  | [ver](docs/features/monitoring/alert-actions.md#get-tablero)         |
| GET    | `/api/v1/dashboard/students`                                                    | Estudiantes activos con semáforo de riesgo   | JWT + sesión  | students:view · ADMIN, SUPERVISOR, IES_OPERATOR                  | [ver](docs/features/monitoring/student-risk-board.md#get-students)   |
| GET    | `/api/v1/dashboard/analytics`                                                   | Agregados del tablero                        | JWT + sesión  | cualquier autenticado · ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [ver](docs/features/monitoring/dashboard-analytics.md#get-analytics) |
| POST   | `/api/v1/report-exports`                                                        | Encolar un informe                           | JWT + sesión  | export · ADMIN, SUPERVISOR, IES_OPERATOR                         | [ver](docs/features/monitoring/report-exports.md#post-export)        |
| GET    | `/api/v1/report-exports`                                                        | Listar mis informes                          | JWT + sesión  | export · ADMIN, SUPERVISOR, IES_OPERATOR                         | [ver](docs/features/monitoring/report-exports.md#get-exports)        |
| GET    | `/api/v1/report-exports/{id}`                                                   | Estado de un informe                         | JWT + sesión  | export · ADMIN, SUPERVISOR, IES_OPERATOR                         | [ver](docs/features/monitoring/report-exports.md#get-export)         |
| GET    | `/api/v1/report-exports/{id}/file`                                              | Descargar el XLSX                            | JWT + sesión  | export · ADMIN, SUPERVISOR, IES_OPERATOR                         | [ver](docs/features/monitoring/report-exports.md#get-file)           |

### Plataforma

| Método | Endpoint  | Descripción            | Autenticación | Permiso · Roles | Documentación                               |
| ------ | --------- | ---------------------- | ------------- | --------------- | ------------------------------------------- |
| GET    | `/health` | Comprobación de estado | Pública       | público         | [ver](docs/infrastructure/observability.md) |

## 6. Casos de uso

### Identidad y acceso

| ID     | Caso de uso                          | Actores             | Funcionalidad                                                            | Detalle                                                                          |
| ------ | ------------------------------------ | ------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| UC-001 | Iniciar sesión                       | Cualquier cuenta    | [funcionalidad](docs/features/identity-access/session-authentication.md) | [caso de uso](docs/use-cases/identity-access/UC-001-sign-in.md)                  |
| UC-002 | Obtener token de acceso              | Usuario con sesión  | [funcionalidad](docs/features/identity-access/session-authentication.md) | [caso de uso](docs/use-cases/identity-access/UC-002-issue-access-token.md)       |
| UC-003 | Cerrar sesión                        | Usuario con sesión  | [funcionalidad](docs/features/identity-access/session-authentication.md) | [caso de uso](docs/use-cases/identity-access/UC-003-sign-out.md)                 |
| UC-004 | Consultar usuario actual             | Usuario autenticado | [funcionalidad](docs/features/identity-access/access-control.md)         | [caso de uso](docs/use-cases/identity-access/UC-004-get-current-user.md)         |
| UC-005 | Solicitar recuperación de contraseña | Titular (anónimo)   | [funcionalidad](docs/features/identity-access/password-recovery.md)      | [caso de uso](docs/use-cases/identity-access/UC-005-request-password-reset.md)   |
| UC-006 | Restablecer o definir contraseña     | Titular (anónimo)   | [funcionalidad](docs/features/identity-access/password-recovery.md)      | [caso de uso](docs/use-cases/identity-access/UC-006-reset-password.md)           |
| UC-007 | Crear usuario                        | Administrador       | [funcionalidad](docs/features/identity-access/user-management.md)        | [caso de uso](docs/use-cases/identity-access/UC-007-create-user.md)              |
| UC-008 | Listar usuarios                      | Administrador       | [funcionalidad](docs/features/identity-access/user-management.md)        | [caso de uso](docs/use-cases/identity-access/UC-008-list-users.md)               |
| UC-009 | Consultar usuario                    | Administrador       | [funcionalidad](docs/features/identity-access/user-management.md)        | [caso de uso](docs/use-cases/identity-access/UC-009-get-user.md)                 |
| UC-010 | Actualizar usuario                   | Administrador       | [funcionalidad](docs/features/identity-access/user-management.md)        | [caso de uso](docs/use-cases/identity-access/UC-010-update-user.md)              |
| UC-011 | Activar o desactivar usuario         | Administrador       | [funcionalidad](docs/features/identity-access/user-management.md)        | [caso de uso](docs/use-cases/identity-access/UC-011-change-user-status.md)       |
| UC-012 | Enviar correo transaccional          | Sistema             | [funcionalidad](docs/features/identity-access/email-delivery.md)         | [caso de uso](docs/use-cases/identity-access/UC-012-send-transactional-email.md) |
| UC-013 | Consultar bitácora                   | Administrador       | [funcionalidad](docs/features/identity-access/audit-log.md)              | [caso de uso](docs/use-cases/identity-access/UC-013-query-audit-log.md)          |
| UC-014 | Registrar operación en bitácora      | Sistema             | [funcionalidad](docs/features/identity-access/audit-log.md)              | [caso de uso](docs/use-cases/identity-access/UC-014-record-audit-entry.md)       |

### Instituciones, programas y periodos

| ID     | Caso de uso                                   | Actores                                  | Funcionalidad                                                             | Detalle                                                                            |
| ------ | --------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| UC-020 | Registrar IES                                 | ADMIN                                    | [funcionalidad](docs/features/institutions/ies-registration.md)           | [caso de uso](docs/use-cases/institutions/UC-020-register-ies.md)                  |
| UC-021 | Consultar IES                                 | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/institutions/ies-query.md)                  | [caso de uso](docs/use-cases/institutions/UC-021-view-ies.md)                      |
| UC-022 | Actualizar datos y estado de IES              | ADMIN                                    | [funcionalidad](docs/features/institutions/ies-update.md)                 | [caso de uso](docs/use-cases/institutions/UC-022-update-ies.md)                    |
| UC-023 | Activar IES al asignar modelo                 | Sistema                                  | [funcionalidad](docs/features/institutions/ies-automatic-activation.md)   | [caso de uso](docs/use-cases/institutions/UC-023-activate-ies-on-grading-model.md) |
| UC-024 | Registrar programa académico                  | ADMIN                                    | [funcionalidad](docs/features/institutions/program-management.md)         | [caso de uso](docs/use-cases/institutions/UC-024-register-program.md)              |
| UC-025 | Editar programa académico                     | ADMIN                                    | [funcionalidad](docs/features/institutions/program-management.md)         | [caso de uso](docs/use-cases/institutions/UC-025-update-program.md)                |
| UC-026 | Activar o desactivar programa                 | ADMIN                                    | [funcionalidad](docs/features/institutions/program-management.md)         | [caso de uso](docs/use-cases/institutions/UC-026-change-program-status.md)         |
| UC-027 | Consultar programas                           | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/institutions/program-query.md)              | [caso de uso](docs/use-cases/institutions/UC-027-view-programs.md)                 |
| UC-028 | Consultar totales de programas                | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/institutions/program-query.md)              | [caso de uso](docs/use-cases/institutions/UC-028-view-program-stats.md)            |
| UC-029 | Registrar periodo académico                   | ADMIN                                    | [funcionalidad](docs/features/institutions/academic-period-management.md) | [caso de uso](docs/use-cases/institutions/UC-029-create-academic-period.md)        |
| UC-030 | Editar periodo académico                      | ADMIN                                    | [funcionalidad](docs/features/institutions/academic-period-management.md) | [caso de uso](docs/use-cases/institutions/UC-030-update-academic-period.md)        |
| UC-031 | Consultar periodos académicos                 | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/institutions/academic-period-query.md)      | [caso de uso](docs/use-cases/institutions/UC-031-view-academic-periods.md)         |
| UC-032 | Abrir periodo                                 | ADMIN                                    | [funcionalidad](docs/features/institutions/academic-period-lifecycle.md)  | [caso de uso](docs/use-cases/institutions/UC-032-open-academic-period.md)          |
| UC-033 | Cerrar periodo                                | ADMIN                                    | [funcionalidad](docs/features/institutions/academic-period-lifecycle.md)  | [caso de uso](docs/use-cases/institutions/UC-033-close-academic-period.md)         |
| UC-034 | Reabrir periodo                               | ADMIN                                    | [funcionalidad](docs/features/institutions/academic-period-lifecycle.md)  | [caso de uso](docs/use-cases/institutions/UC-034-reopen-academic-period.md)        |
| UC-035 | Consultar configuración por IES de un periodo | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/institutions/academic-period-query.md)      | [caso de uso](docs/use-cases/institutions/UC-035-view-period-ies-settings.md)      |
| UC-036 | Prorrogar plazo de notas de una IES           | ADMIN                                    | [funcionalidad](docs/features/institutions/period-deadline-extension.md)  | [caso de uso](docs/use-cases/institutions/UC-036-extend-ies-deadline.md)           |
| UC-037 | Solicitar cierre del periodo por IES          | IES_OPERATOR                             | [funcionalidad](docs/features/institutions/period-ies-closure.md)         | [caso de uso](docs/use-cases/institutions/UC-037-request-ies-closure.md)           |
| UC-038 | Aprobar cierre por IES                        | ADMIN                                    | [funcionalidad](docs/features/institutions/period-ies-closure.md)         | [caso de uso](docs/use-cases/institutions/UC-038-approve-ies-closure.md)           |
| UC-039 | Rechazar cierre por IES                       | ADMIN                                    | [funcionalidad](docs/features/institutions/period-ies-closure.md)         | [caso de uso](docs/use-cases/institutions/UC-039-reject-ies-closure.md)            |

### Beneficiarios

| ID     | Caso de uso                      | Actores                         | Funcionalidad                                                     | Detalle                                                                         |
| ------ | -------------------------------- | ------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| UC-040 | Registrar beneficiario           | ADMIN, IES_OPERATOR             | [funcionalidad](docs/features/beneficiaries/registration.md)      | [caso de uso](docs/use-cases/beneficiaries/UC-040-register-beneficiary.md)      |
| UC-041 | Listar beneficiarios             | ADMIN, SUPERVISOR, IES_OPERATOR | [funcionalidad](docs/features/beneficiaries/search-and-detail.md) | [caso de uso](docs/use-cases/beneficiaries/UC-041-list-beneficiaries.md)        |
| UC-042 | Ver detalle                      | ADMIN, SUPERVISOR, IES_OPERATOR | [funcionalidad](docs/features/beneficiaries/search-and-detail.md) | [caso de uso](docs/use-cases/beneficiaries/UC-042-get-beneficiary.md)           |
| UC-043 | Actualizar datos                 | ADMIN, IES_OPERATOR             | [funcionalidad](docs/features/beneficiaries/update.md)            | [caso de uso](docs/use-cases/beneficiaries/UC-043-update-beneficiary.md)        |
| UC-044 | Corregir matricula               | ADMIN                           | [funcionalidad](docs/features/beneficiaries/update.md)            | [caso de uso](docs/use-cases/beneficiaries/UC-044-correct-enrollment.md)        |
| UC-045 | Cambiar estado                   | ADMIN, IES_OPERATOR             | [funcionalidad](docs/features/beneficiaries/status-lifecycle.md)  | [caso de uso](docs/use-cases/beneficiaries/UC-045-change-status.md)             |
| UC-046 | Revertir perdida del beneficio   | ADMIN, SUPERVISOR               | [funcionalidad](docs/features/beneficiaries/status-lifecycle.md)  | [caso de uso](docs/use-cases/beneficiaries/UC-046-reverse-benefit-loss.md)      |
| UC-047 | Aplicar resultado de promocion   | Sistema                         | [funcionalidad](docs/features/beneficiaries/status-lifecycle.md)  | [caso de uso](docs/use-cases/beneficiaries/UC-047-apply-promotion-outcome.md)   |
| UC-048 | Revisar libro de importacion     | ADMIN, IES_OPERATOR             | [funcionalidad](docs/features/beneficiaries/bulk-import.md)       | [caso de uso](docs/use-cases/beneficiaries/UC-048-review-import-workbook.md)    |
| UC-049 | Importar beneficiarios           | ADMIN, IES_OPERATOR             | [funcionalidad](docs/features/beneficiaries/bulk-import.md)       | [caso de uso](docs/use-cases/beneficiaries/UC-049-import-beneficiaries.md)      |
| UC-050 | Provisionar cuenta de estudiante | Sistema, Estudiante             | [funcionalidad](docs/features/beneficiaries/student-accounts.md)  | [caso de uso](docs/use-cases/beneficiaries/UC-050-provision-student-account.md) |

### Seguimiento académico

| ID     | Caso de uso                             | Actores                                             | Funcionalidad                                                                 | Detalle                                                                                     |
| ------ | --------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| UC-060 | Abrir ficha de seguimiento              | Operador IES                                        | [funcionalidad](docs/features/academic-tracking/record-creation.md)           | [caso de uso](docs/use-cases/academic-tracking/UC-060-open-tracking-record.md)              |
| UC-061 | Generar fichas al abrir un periodo      | Sistema                                             | [funcionalidad](docs/features/academic-tracking/record-creation.md)           | [caso de uso](docs/use-cases/academic-tracking/UC-061-generate-records-on-period-opened.md) |
| UC-062 | Crear o alinear ficha por promoción     | Sistema (promociones)                               | [funcionalidad](docs/features/academic-tracking/record-creation.md)           | [caso de uso](docs/use-cases/academic-tracking/UC-062-align-record-on-promotion.md)         |
| UC-063 | Consultar el consolidado de seguimiento | Administrador, Supervisor, Operador IES, Estudiante | [funcionalidad](docs/features/academic-tracking/record-query.md)              | [caso de uso](docs/use-cases/academic-tracking/UC-063-list-consolidated-tracking.md)        |
| UC-064 | Consultar una ficha                     | Administrador, Supervisor, Operador IES, Estudiante | [funcionalidad](docs/features/academic-tracking/record-query.md)              | [caso de uso](docs/use-cases/academic-tracking/UC-064-view-tracking-record.md)              |
| UC-065 | Registrar o enviar nota de corte        | Operador IES                                        | [funcionalidad](docs/features/academic-tracking/cutoff-grades.md)             | [caso de uso](docs/use-cases/academic-tracking/UC-065-register-cutoff-grade.md)             |
| UC-066 | Corregir una nota enviada               | Operador IES                                        | [funcionalidad](docs/features/academic-tracking/cutoff-correction-history.md) | [caso de uso](docs/use-cases/academic-tracking/UC-066-correct-submitted-grade.md)           |
| UC-067 | Consultar el historial de una nota      | Administrador, Supervisor, Operador IES, Estudiante | [funcionalidad](docs/features/academic-tracking/cutoff-correction-history.md) | [caso de uso](docs/use-cases/academic-tracking/UC-067-view-grade-history.md)                |
| UC-068 | Actualizar métricas e inglés            | Operador IES                                        | [funcionalidad](docs/features/academic-tracking/metrics-english.md)           | [caso de uso](docs/use-cases/academic-tracking/UC-068-update-metrics-and-english.md)        |
| UC-069 | Calcular notas, estado y advertencias   | Sistema                                             | [funcionalidad](docs/features/academic-tracking/grade-calculation.md)         | [caso de uso](docs/use-cases/academic-tracking/UC-069-calculate-grades-and-status.md)       |
| UC-070 | Solicitar el cierre de una ficha        | Operador IES                                        | [funcionalidad](docs/features/academic-tracking/closure-workflow.md)          | [caso de uso](docs/use-cases/academic-tracking/UC-070-request-record-closure.md)            |
| UC-071 | Aprobar y cerrar una ficha              | Administrador                                       | [funcionalidad](docs/features/academic-tracking/closure-workflow.md)          | [caso de uso](docs/use-cases/academic-tracking/UC-071-approve-and-close-record.md)          |
| UC-072 | Devolver una ficha para corrección      | Administrador                                       | [funcionalidad](docs/features/academic-tracking/closure-workflow.md)          | [caso de uso](docs/use-cases/academic-tracking/UC-072-return-record-for-correction.md)      |

### Modelos de calificación y promoción

| ID     | Caso de uso                                  | Actores                                                     | Funcionalidad                                                                | Detalle                                                                                    |
| ------ | -------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| UC-080 | Consultar plantillas de modelos              | Administrador, Operador IES                                 | [funcionalidad](docs/features/grading-promotion/grading-model-catalog.md)    | [caso de uso](docs/use-cases/grading-promotion/UC-080-list-grading-model-templates.md)     |
| UC-081 | Crear modelo de calificación                 | Administrador                                               | [funcionalidad](docs/features/grading-promotion/grading-model-catalog.md)    | [caso de uso](docs/use-cases/grading-promotion/UC-081-create-grading-model.md)             |
| UC-082 | Consultar catálogo de modelos y versiones    | Cualquier usuario autenticado                               | [funcionalidad](docs/features/grading-promotion/grading-model-catalog.md)    | [caso de uso](docs/use-cases/grading-promotion/UC-082-browse-grading-model-catalog.md)     |
| UC-083 | Editar versión en borrador                   | Administrador                                               | [funcionalidad](docs/features/grading-promotion/grading-model-versioning.md) | [caso de uso](docs/use-cases/grading-promotion/UC-083-edit-draft-grading-model-version.md) |
| UC-084 | Publicar versión                             | Administrador                                               | [funcionalidad](docs/features/grading-promotion/grading-model-versioning.md) | [caso de uso](docs/use-cases/grading-promotion/UC-084-publish-grading-model-version.md)    |
| UC-085 | Crear nueva versión desde la publicada       | Administrador                                               | [funcionalidad](docs/features/grading-promotion/grading-model-versioning.md) | [caso de uso](docs/use-cases/grading-promotion/UC-085-revise-published-grading-model.md)   |
| UC-086 | Asignar versión a IES o programa             | Administrador, Operador IES delegado                        | [funcionalidad](docs/features/grading-promotion/grading-model-assignment.md) | [caso de uso](docs/use-cases/grading-promotion/UC-086-assign-grading-model-version.md)     |
| UC-087 | Consultar asignaciones de una IES            | Administrador, Supervisor, Operador IES                     | [funcionalidad](docs/features/grading-promotion/grading-model-assignment.md) | [caso de uso](docs/use-cases/grading-promotion/UC-087-view-grading-model-assignments.md)   |
| UC-088 | Evaluar promoción de un periodo cerrado      | Administrador, Operador IES                                 | [funcionalidad](docs/features/grading-promotion/promotion-evaluation.md)     | [caso de uso](docs/use-cases/grading-promotion/UC-088-evaluate-promotion.md)               |
| UC-089 | Consultar evaluaciones de promoción          | Administrador, Supervisor, Operador IES                     | [funcionalidad](docs/features/grading-promotion/promotion-evaluation.md)     | [caso de uso](docs/use-cases/grading-promotion/UC-089-view-promotion-evaluations.md)       |
| UC-090 | Ajustar clasificación manualmente            | Administrador, Operador IES                                 | [funcionalidad](docs/features/grading-promotion/promotion-evaluation.md)     | [caso de uso](docs/use-cases/grading-promotion/UC-090-adjust-promotion-evaluation.md)      |
| UC-091 | Solicitar excepción de promoción             | Administrador, Operador IES                                 | [funcionalidad](docs/features/grading-promotion/promotion-exceptions.md)     | [caso de uso](docs/use-cases/grading-promotion/UC-091-request-promotion-exception.md)      |
| UC-092 | Consultar excepciones                        | Administrador, Supervisor, Operador IES                     | [funcionalidad](docs/features/grading-promotion/promotion-exceptions.md)     | [caso de uso](docs/use-cases/grading-promotion/UC-092-view-promotion-exceptions.md)        |
| UC-093 | Aprobar o rechazar excepción                 | Administrador                                               | [funcionalidad](docs/features/grading-promotion/promotion-exceptions.md)     | [caso de uso](docs/use-cases/grading-promotion/UC-093-review-promotion-exception.md)       |
| UC-094 | Ejecutar promoción individual o masiva       | Administrador, Operador IES                                 | [funcionalidad](docs/features/grading-promotion/promotion-execution.md)      | [caso de uso](docs/use-cases/grading-promotion/UC-094-execute-promotion.md)                |
| UC-095 | Consultar historial de promociones           | Administrador, Supervisor, Operador IES, Estudiante         | [funcionalidad](docs/features/grading-promotion/promotion-execution.md)      | [caso de uso](docs/use-cases/grading-promotion/UC-095-view-promotion-history.md)           |
| UC-096 | Consultar plan de mejora                     | Administrador, Supervisor, Operador IES, Estudiante titular | [funcionalidad](docs/features/grading-promotion/improvement-plan.md)         | [caso de uso](docs/use-cases/grading-promotion/UC-096-read-improvement-plan.md)            |
| UC-097 | Evaluar automáticamente al cerrar un periodo | Sistema                                                     | [funcionalidad](docs/features/grading-promotion/promotion-evaluation.md)     | [caso de uso](docs/use-cases/grading-promotion/UC-097-evaluate-on-period-closure.md)       |

### Autorreportes y bienestar

| ID     | Caso de uso                               | Actores                                  | Funcionalidad                                                            | Detalle                                                                                |
| ------ | ----------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| UC-100 | Consultar el banco de preguntas           | ADMIN                                    | [funcionalidad](docs/features/student-support/self-report-forms.md)      | [caso de uso](docs/use-cases/student-support/UC-100-browse-question-bank.md)           |
| UC-101 | Consultar versiones del formulario        | ADMIN                                    | [funcionalidad](docs/features/student-support/self-report-forms.md)      | [caso de uso](docs/use-cases/student-support/UC-101-browse-form-versions.md)           |
| UC-102 | Publicar una versión del formulario       | ADMIN                                    | [funcionalidad](docs/features/student-support/self-report-forms.md)      | [caso de uso](docs/use-cases/student-support/UC-102-publish-form-version.md)           |
| UC-103 | Consultar disponibilidad del autorreporte | STUDENT                                  | [funcionalidad](docs/features/student-support/self-report-submission.md) | [caso de uso](docs/use-cases/student-support/UC-103-check-self-report-availability.md) |
| UC-104 | Enviar autorreporte                       | STUDENT                                  | [funcionalidad](docs/features/student-support/self-report-submission.md) | [caso de uso](docs/use-cases/student-support/UC-104-submit-self-report.md)             |
| UC-105 | Listar autorreportes                      | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/student-support/self-report-queries.md)    | [caso de uso](docs/use-cases/student-support/UC-105-list-self-reports.md)              |
| UC-106 | Ver el detalle de un autorreporte         | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/student-support/self-report-queries.md)    | [caso de uso](docs/use-cases/student-support/UC-106-view-self-report.md)               |
| UC-107 | Exportar autorreportes a XLSX             | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/student-support/self-report-export.md)     | [caso de uso](docs/use-cases/student-support/UC-107-export-self-reports.md)            |
| UC-110 | Consultar frecuencia de bienestar         | ADMIN, IES_OPERATOR                      | [funcionalidad](docs/features/student-support/wellbeing-frequency.md)    | [caso de uso](docs/use-cases/student-support/UC-110-view-wellbeing-frequency.md)       |
| UC-111 | Configurar frecuencia de bienestar        | ADMIN                                    | [funcionalidad](docs/features/student-support/wellbeing-frequency.md)    | [caso de uso](docs/use-cases/student-support/UC-111-configure-wellbeing-frequency.md)  |
| UC-112 | Registrar indicador de bienestar          | IES_OPERATOR                             | [funcionalidad](docs/features/student-support/wellbeing-indicators.md)   | [caso de uso](docs/use-cases/student-support/UC-112-register-wellbeing-indicator.md)   |
| UC-113 | Corregir indicador de bienestar           | IES_OPERATOR                             | [funcionalidad](docs/features/student-support/wellbeing-indicators.md)   | [caso de uso](docs/use-cases/student-support/UC-113-correct-wellbeing-indicator.md)    |
| UC-114 | Listar indicadores de una ficha           | ADMIN, IES_OPERATOR                      | [funcionalidad](docs/features/student-support/wellbeing-indicators.md)   | [caso de uso](docs/use-cases/student-support/UC-114-list-record-indicators.md)         |
| UC-115 | Ver un indicador                          | ADMIN, IES_OPERATOR                      | [funcionalidad](docs/features/student-support/wellbeing-indicators.md)   | [caso de uso](docs/use-cases/student-support/UC-115-view-wellbeing-indicator.md)       |
| UC-116 | Consultar historial de bienestar          | ADMIN, IES_OPERATOR                      | [funcionalidad](docs/features/student-support/wellbeing-indicators.md)   | [caso de uso](docs/use-cases/student-support/UC-116-view-wellbeing-history.md)         |

### Condonación y evidencias

| ID     | Caso de uso                         | Actores                                  | Funcionalidad                                                               | Detalle                                                                      |
| ------ | ----------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| UC-120 | Listar el catálogo de actividades   | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/condonation/activity-catalog.md)              | [caso de uso](docs/use-cases/condonation/UC-120-list-activity-catalog.md)    |
| UC-121 | Crear un plan de condonación        | IES_OPERATOR, STUDENT                    | [funcionalidad](docs/features/condonation/plan-proposal.md)                 | [caso de uso](docs/use-cases/condonation/UC-121-create-condonation-plan.md)  |
| UC-122 | Corregir un plan                    | IES_OPERATOR, STUDENT                    | [funcionalidad](docs/features/condonation/plan-proposal.md)                 | [caso de uso](docs/use-cases/condonation/UC-122-correct-condonation-plan.md) |
| UC-123 | Listar planes                       | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/condonation/plan-proposal.md)                 | [caso de uso](docs/use-cases/condonation/UC-123-list-condonation-plans.md)   |
| UC-124 | Consultar un plan                   | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/condonation/plan-proposal.md)                 | [caso de uso](docs/use-cases/condonation/UC-124-get-condonation-plan.md)     |
| UC-125 | Consultar versiones de un plan      | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/condonation/plan-proposal.md)                 | [caso de uso](docs/use-cases/condonation/UC-125-list-plan-versions.md)       |
| UC-126 | Enviar un plan a revisión           | IES_OPERATOR                             | [funcionalidad](docs/features/condonation/plan-review.md)                   | [caso de uso](docs/use-cases/condonation/UC-126-submit-plan-for-review.md)   |
| UC-127 | Aprobar o rechazar un plan          | ADMIN, SUPERVISOR                        | [funcionalidad](docs/features/condonation/plan-review.md)                   | [caso de uso](docs/use-cases/condonation/UC-127-review-condonation-plan.md)  |
| UC-128 | Registrar una actividad ejecutada   | IES_OPERATOR, STUDENT                    | [funcionalidad](docs/features/condonation/plan-execution-and-evaluation.md) | [caso de uso](docs/use-cases/condonation/UC-128-record-plan-activity.md)     |
| UC-129 | Presentar el informe de actividades | IES_OPERATOR                             | [funcionalidad](docs/features/condonation/plan-execution-and-evaluation.md) | [caso de uso](docs/use-cases/condonation/UC-129-submit-activity-report.md)   |
| UC-130 | Evaluar el informe                  | ADMIN, SUPERVISOR                        | [funcionalidad](docs/features/condonation/plan-execution-and-evaluation.md) | [caso de uso](docs/use-cases/condonation/UC-130-evaluate-activity-report.md) |
| UC-131 | Certificar y condonar               | ADMIN                                    | [funcionalidad](docs/features/condonation/plan-closure.md)                  | [caso de uso](docs/use-cases/condonation/UC-131-close-condonation.md)        |
| UC-132 | Consultar la constancia de cierre   | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/condonation/plan-closure.md)                  | [caso de uso](docs/use-cases/condonation/UC-132-read-closing-record.md)      |
| UC-133 | Subir una evidencia                 | ADMIN, IES_OPERATOR, STUDENT             | [funcionalidad](docs/features/condonation/evidence-upload.md)               | [caso de uso](docs/use-cases/condonation/UC-133-upload-evidence.md)          |
| UC-134 | Listar evidencias                   | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/condonation/evidence-access.md)               | [caso de uso](docs/use-cases/condonation/UC-134-list-evidences.md)           |
| UC-135 | Consultar una evidencia             | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/condonation/evidence-access.md)               | [caso de uso](docs/use-cases/condonation/UC-135-get-evidence.md)             |
| UC-136 | Descargar el archivo                | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/condonation/evidence-access.md)               | [caso de uso](docs/use-cases/condonation/UC-136-download-evidence-file.md)   |
| UC-137 | Revisar una evidencia               | ADMIN, SUPERVISOR                        | [funcionalidad](docs/features/condonation/evidence-review.md)               | [caso de uso](docs/use-cases/condonation/UC-137-review-evidence.md)          |
| UC-138 | Custodiar un archivo privado        | Sistema                                  | [funcionalidad](docs/features/condonation/file-storage.md)                  | [caso de uso](docs/use-cases/condonation/UC-138-store-private-file.md)       |

### Riesgo, alertas, tableros y reportes

| ID     | Caso de uso                                    | Actores                                  | Funcionalidad                                                      | Detalle                                                                         |
| ------ | ---------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| UC-140 | Calcular riesgo automáticamente                | Sistema                                  | [funcionalidad](docs/features/monitoring/risk-engine.md)           | [caso de uso](docs/use-cases/monitoring/UC-140-calculate-risk-automatically.md) |
| UC-141 | Recalcular riesgo manualmente                  | ADMIN, IES_OPERATOR                      | [funcionalidad](docs/features/monitoring/risk-assessments.md)      | [caso de uso](docs/use-cases/monitoring/UC-141-recalculate-beneficiary-risk.md) |
| UC-142 | Consultar evaluaciones de riesgo               | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | [funcionalidad](docs/features/monitoring/risk-assessments.md)      | [caso de uso](docs/use-cases/monitoring/UC-142-view-risk-assessments.md)        |
| UC-143 | Consultar la explicación del riesgo            | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/monitoring/risk-assessments.md)      | [caso de uso](docs/use-cases/monitoring/UC-143-explain-risk-level.md)           |
| UC-144 | Consultar política de riesgo                   | ADMIN, operador de BD (CLI)              | [funcionalidad](docs/features/monitoring/risk-policies.md)         | [caso de uso](docs/use-cases/monitoring/UC-144-view-risk-policy.md)             |
| UC-145 | Configurar política de riesgo                  | ADMIN, operador de BD (CLI)              | [funcionalidad](docs/features/monitoring/risk-policies.md)         | [caso de uso](docs/use-cases/monitoring/UC-145-configure-risk-policy.md)        |
| UC-146 | Listar alertas                                 | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/monitoring/alerts.md)                | [caso de uso](docs/use-cases/monitoring/UC-146-list-alerts.md)                  |
| UC-147 | Consultar historial de una alerta              | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/monitoring/alerts.md)                | [caso de uso](docs/use-cases/monitoring/UC-147-view-alert-history.md)           |
| UC-148 | Cerrar una alerta                              | ADMIN, IES_OPERATOR                      | [funcionalidad](docs/features/monitoring/alerts.md)                | [caso de uso](docs/use-cases/monitoring/UC-148-close-alert.md)                  |
| UC-149 | Abrir, actualizar o cerrar la alerta de riesgo | Sistema                                  | [funcionalidad](docs/features/monitoring/alerts.md)                | [caso de uso](docs/use-cases/monitoring/UC-149-synchronize-risk-alert.md)       |
| UC-150 | Detectar cortes y autorreportes faltantes      | Sistema                                  | [funcionalidad](docs/features/monitoring/missing-record-alerts.md) | [caso de uso](docs/use-cases/monitoring/UC-150-detect-missing-records.md)       |
| UC-151 | Listar acciones de una alerta                  | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/monitoring/alert-actions.md)         | [caso de uso](docs/use-cases/monitoring/UC-151-list-alert-actions.md)           |
| UC-152 | Registrar una acción de seguimiento            | ADMIN, IES_OPERATOR                      | [funcionalidad](docs/features/monitoring/alert-actions.md)         | [caso de uso](docs/use-cases/monitoring/UC-152-add-alert-action.md)             |
| UC-153 | Actualizar o completar una acción              | ADMIN, IES_OPERATOR                      | [funcionalidad](docs/features/monitoring/alert-actions.md)         | [caso de uso](docs/use-cases/monitoring/UC-153-update-alert-action.md)          |
| UC-154 | Consultar el tablero de acciones               | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/monitoring/alert-actions.md)         | [caso de uso](docs/use-cases/monitoring/UC-154-view-action-board.md)            |
| UC-155 | Notificar alertas por correo                   | Sistema                                  | [funcionalidad](docs/features/monitoring/notifications.md)         | [caso de uso](docs/use-cases/monitoring/UC-155-notify-new-alerts.md)            |
| UC-156 | Recordar autorreportes                         | Sistema                                  | [funcionalidad](docs/features/monitoring/notifications.md)         | [caso de uso](docs/use-cases/monitoring/UC-156-remind-self-reports.md)          |
| UC-157 | Notificar plazos al abrir un periodo           | Sistema                                  | [funcionalidad](docs/features/monitoring/notifications.md)         | [caso de uso](docs/use-cases/monitoring/UC-157-notify-period-deadlines.md)      |
| UC-158 | Ver el semáforo de estudiantes                 | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/monitoring/student-risk-board.md)    | [caso de uso](docs/use-cases/monitoring/UC-158-view-student-risk-board.md)      |
| UC-159 | Consultar la analítica del tablero             | Cualquier usuario autenticado            | [funcionalidad](docs/features/monitoring/dashboard-analytics.md)   | [caso de uso](docs/use-cases/monitoring/UC-159-view-dashboard-analytics.md)     |
| UC-160 | Solicitar un informe                           | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/monitoring/report-exports.md)        | [caso de uso](docs/use-cases/monitoring/UC-160-request-report-export.md)        |
| UC-161 | Consultar mis informes                         | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/monitoring/report-exports.md)        | [caso de uso](docs/use-cases/monitoring/UC-161-view-report-exports.md)          |
| UC-162 | Descargar un informe                           | ADMIN, SUPERVISOR, IES_OPERATOR          | [funcionalidad](docs/features/monitoring/report-exports.md)        | [caso de uso](docs/use-cases/monitoring/UC-162-download-report.md)              |
| UC-163 | Generar el archivo del informe                 | Sistema                                  | [funcionalidad](docs/features/monitoring/report-generation.md)     | [caso de uso](docs/use-cases/monitoring/UC-163-generate-report-file.md)         |
| UC-164 | Expirar archivos de informes                   | Sistema                                  | [funcionalidad](docs/features/monitoring/report-generation.md)     | [caso de uso](docs/use-cases/monitoring/UC-164-expire-report-files.md)          |

## 7. Flujos principales

### Inicio de sesión y petición autenticada

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant B as better-auth
  participant D as PostgreSQL
  C->>A: POST /api/v1/auth/login
  A->>B: signIn con correo y contraseña
  B->>D: verifica cuenta y crea sesión
  A-->>C: cookie de sesión
  C->>A: POST /api/v1/auth/refresh
  A-->>C: JWT de 10 minutos
  C->>A: petición con Authorization Bearer
  A->>D: comprueba sesión, usuario ACTIVE y rol
  A->>A: permiso, rate limit, validación y alcance
  A-->>C: respuesta
```

Excepciones: [sesión y autenticación](docs/features/identity-access/session-authentication.md).

### Ciclo académico de un periodo

```mermaid
sequenceDiagram
  participant AD as ADMIN
  participant OP as Operador IES
  participant API as API
  participant EV as Eventos en memoria
  AD->>API: abrir periodo
  API->>EV: periodo abierto
  EV->>API: crea fichas de seguimiento
  OP->>API: registra notas y métricas
  OP->>API: solicita cierre de ficha
  AD->>API: cierra ficha
  OP->>API: solicita cierre del periodo para la IES
  AD->>API: aprueba el cierre
  API->>EV: cierre aprobado para la IES
  EV->>API: pre-evalúa las promociones de la IES
  AD->>API: cierra el periodo
  API->>EV: periodo cerrado
  EV->>API: pre-evalúa promociones
  OP->>API: ejecuta la promoción
```

Cada paso tiene su ruta alternativa y sus errores: [periodos e IES](docs/features/institutions/), [seguimiento](docs/features/academic-tracking/) y [promoción](docs/features/grading-promotion/). Los eventos no se reintentan si el proceso cae (F-ARC-001).

### Condonación

```mermaid
sequenceDiagram
  participant OP as Operador IES
  participant BE as Becario
  participant API as API
  participant SE as ADMIN o SUPERVISOR
  participant AD as ADMIN
  OP->>API: crea el plan en DRAFT (también puede el becario)
  OP->>API: envía el plan (IN_REVIEW)
  SE->>API: aprueba (APPROVED) o rechaza (REJECTED)
  OP->>API: registra actividades, IN_PROGRESS (también el becario)
  BE->>API: carga evidencias (también el operador o ADMIN)
  SE->>API: revisa las evidencias
  OP->>API: presenta el informe (REPORT_SUBMITTED)
  SE->>API: evalúa (COMPLETED, PARTIAL o NOT_COMPLETED)
  AD->>API: cierra la condonación
```

El cierre es solo de `ADMIN` y exige, entre otras condiciones, que el beneficiario esté `GRADUATED` ([cierre](docs/features/condonation/plan-closure.md)).

El orden exacto, los estados y quién puede cada paso: [funcionalidades de condonación](docs/features/condonation/). Riesgo y alertas: [monitoreo](docs/features/monitoring/).

## 8. Estructura del repositorio

| Ruta                | Responsabilidad                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `app/`              | Proyecto Node completo                                                                           |
| `app/src/modules/`  | Un módulo por funcionalidad: HTTP, reglas, datos y respuesta                                     |
| `app/src/common/`   | Piezas transversales (guards, interceptores, puertos, esquemas, enums); no importa de `modules/` |
| `app/src/config/`   | Seguridad y configuración: CSRF, límites, Swagger, errores de OpenAPI                            |
| `app/src/database/` | Clientes Prisma (público y por IES), transacciones y traducción de errores de base               |
| `app/prisma/`       | Esquemas, migraciones (público y por IES) y semillas                                             |
| `app/test/`         | Pruebas E2E y de integración, con sus dobles                                                     |
| `app/scripts/`      | Migración de esquemas de IES y comprobación de estructura                                        |
| `.github/`          | CI, plantillas y políticas                                                                       |
| `docs/`             | Documentación técnica; [índice](docs/README.md)                                                  |
| `specs/`            | Requisitos y decisiones de intención (pueden ir por detrás del código)                           |
| `ai/`               | Reglas para personas y agentes                                                                   |

## 9. Base de datos

PostgreSQL 16 con Prisma 7. `public` tiene 26 tablas compartidas (cuentas, IES, programas, periodos, modelos, políticas, auditoría, colas) y cada `ies_*` 25 tablas con los datos de sus becarios. Las migraciones de `public` e IES son independientes; la integridad se apoya en claves foráneas, restricciones y triggers.

Vista resumida (las cardinalidades y todas las tablas están en los diagramas completos):

```mermaid
erDiagram
  IES ||--o{ PROGRAM : ofrece
  IES ||--o{ PERIOD_IES_CONFIG : configura
  ACADEMIC_PERIOD ||--o{ PERIOD_IES_CONFIG : tiene
  IES ||--o{ BENEFICIARY_INDEX : agrupa
  BENEFICIARY_INDEX |o..|| BENEFICIARY : "indica (esquema de la IES)"
  BENEFICIARY ||--o{ TRACKING_RECORD : tiene
  TRACKING_RECORD ||--o{ CUTOFF_GRADE : contiene
  BENEFICIARY ||--o{ CONDONATION_PLAN : tiene
  BENEFICIARY ||--o{ EVIDENCE : aporta
```

[Modelo de datos](docs/database/data-model.md) · [entidades](docs/database/entities.md) · [diccionario](docs/database/data-dictionary.md) · [migraciones](docs/database/migrations.md) · [transacciones](docs/database/transactions.md) · ER [público](docs/diagrams/database/er-public.md) y [por IES](docs/diagrams/database/er-tenant.md).

## 10. Instalación y configuración

Requisitos: Node.js 22 y Docker con Docker Compose.

```sh
cp .env.example .env
docker compose up --build --watch
```

Los valores de `.env.example` son públicos: sirven solo en tu máquina. En un despliegue genera los tuyos; `BETTER_AUTH_SECRET` y `COOKIE_SECRET` necesitan 32 caracteres o más. Al arrancar se aplican las migraciones de `public` y de cada IES.

**Sin Docker para la API** (desde `app/`, con `DATABASE_URL` en `.env`):

```sh
docker compose up -d db
npm ci
npm run db:migrate
npm run db:migrate:tenants
npm run seed        # opcional, solo development o test
npm run start:dev
```

**Datos de demostración.** Con `NODE_ENV` `development` o `test` se carga una [demo](specs/seeders.md). Todas las cuentas usan la variable `SEED_PASSWORD`.

| Rol            | Cuentas de prueba                                       |
| -------------- | ------------------------------------------------------- |
| `ADMIN`        | `admin@example.com`                                     |
| `SUPERVISOR`   | `supervisor@example.com`                                |
| `IES_OPERATOR` | `operator.{uninorte,unisimon,unilibre,cuc}@example.com` |
| `STUDENT`      | `beca.uninorte.1@example.com`                           |

| Recurso                    | Dirección local                  |
| -------------------------- | -------------------------------- |
| API                        | `http://localhost:3000/api/v1`   |
| Estado                     | `http://localhost:3000/health`   |
| Swagger (no en producción) | `http://localhost:3000/api/docs` |

**Producción:** `npm run build` y `npm run start:prod`, o la imagen de `app/Dockerfile`, con las migraciones aplicadas aparte. El repositorio no contiene flujo de despliegue. Variables y servicios externos: [entornos](docs/infrastructure/environments.md); pasos: [puesta en marcha](docs/development/setup.md) y [despliegue](docs/infrastructure/deployment.md). Archivos subidos: [guía de almacenamiento](docs/guides/almacenamiento-archivos.md).

## 11. Testing y calidad

| Nivel                       | Comando (en `app/`)        | Resultado en este commit                         |
| --------------------------- | -------------------------- | ------------------------------------------------ |
| Unitarias                   | `npm test`                 | 1417 de 1417                                     |
| E2E                         | `npm run test:e2e`         | 191 de 191                                       |
| Integración (Docker)        | `npm run test:integration` | 166 de 166                                       |
| Cobertura (unitarias y E2E) | `npm run test:cov`         | líneas 79,86 %, ramas 67,14 %, funciones 75,51 % |

Medido el 2026-12-21 con Node 24.18.0. Con el límite de 5 s, dos pruebas agotan el tiempo al medir cobertura. Antes de un commit: `typecheck`, `check:structure`, `format:check`, `lint`, `lint:eslint`, `spellcheck`, `knip`, pruebas y `build`. CI y análisis estático: [ci-cd.md](docs/infrastructure/ci-cd.md). Estrategia, casos y escenarios críticos sin pruebas: [docs/testing](docs/testing/README.md).

## 12. Infraestructura y despliegue

Contenedores de Compose: API, migrador de IES, PostgreSQL y Redis (sin uso). GitHub Actions ejecuta calidad, seguridad y publicación de versiones; no despliega. `GET /health` solo indica que el proceso responde. Los logs van a la salida estándar (JSON en producción); no hay métricas ni trazas. Límites de peticiones, semáforos, eventos y archivos son locales a la instancia, lo que condiciona escalar horizontalmente.

[Infraestructura](docs/infrastructure/README.md) · [entornos](docs/infrastructure/environments.md) · [despliegue](docs/infrastructure/deployment.md) · [observabilidad](docs/infrastructure/observability.md) · [diagrama de despliegue](docs/diagrams/architecture/deployment.md)

## 13. Índice de documentación técnica

[**Índice completo**](docs/README.md), documento por documento.

| Área            | Entrada                                                                                                                                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arquitectura    | [overview](docs/architecture/overview.md)                                                                                                                                                                      |
| Negocio         | [overview](docs/business/overview.md)                                                                                                                                                                          |
| Funcionalidades | [docs/features](docs/features/README.md)                                                                                                                                                                       |
| Casos de uso    | [docs/use-cases](docs/use-cases/README.md)                                                                                                                                                                     |
| API             | [docs/api](docs/api/README.md)                                                                                                                                                                                 |
| Seguridad       | [docs/security](docs/security/README.md)                                                                                                                                                                       |
| Base de datos   | [docs/database](docs/database/README.md)                                                                                                                                                                       |
| Infraestructura | [docs/infrastructure](docs/infrastructure/README.md)                                                                                                                                                           |
| Pruebas         | [docs/testing](docs/testing/README.md)                                                                                                                                                                         |
| Desarrollo      | [setup](docs/development/setup.md), [convenciones](docs/development/conventions.md), [contribuir](docs/development/contributing.md)                                                                            |
| Auditoría       | [cobertura](docs/audit/file-review-coverage.md), [trazabilidad](docs/audit/traceability-matrix.md), [deuda técnica](docs/audit/technical-debt.md), [informe](docs/audit/documentation-report.md)               |
| Previa          | [diseño funcional](docs/diseno-funcional/diseno-funcional-v1.0.md), [auditorías](docs/audits/README.md), [ADR](docs/adr/), [changelog](docs/changelog/README.md), [política de seguridad](.github/SECURITY.md) |

Cada versión se publica en [Releases](https://github.com/Beca-de-tu-vida/bdv-backend/releases); proceso en [CONTRIBUTING.md](.github/CONTRIBUTING.md#publicar-una-versión).
