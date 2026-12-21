# Índice de documentación técnica

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.
> Documento generado a partir de la revisión del código.

## docs

- [openapi.json](openapi.json)

## docs/adr

- [ADR-001: Puertos desacoplados y validación diferida para el módulo IES (HU-01)](adr/ADR-001-ies-ports-and-deferred-validation.md)
- [ADR-002: Puertos desacoplados, ventanas estructuradas y ciclo de vida en Periodos Académicos (HU-05)](adr/ADR-002-academic-periods-ports-and-lifecycle.md)
- [ADR-003: Puertos compartidos, Zod y permisos de la autenticación para IES y periodos](adr/ADR-003-shared-ports-and-zod.md)
- [ADR-004: Un esquema de Postgres por IES](adr/ADR-004-one-schema-per-ies.md)

## docs/api

- [API HTTP](api/README.md)
- [API de seguimiento académico](api/academic-tracking.md)
- [Autenticación de la API](api/authentication.md)
- [API de beneficiarios](api/beneficiaries.md)
- [API — condonation (planes, evidencias y almacenamiento)](api/condonation.md)
- [Convenciones de la API](api/conventions.md)
- [Catálogo de endpoints](api/endpoint-catalog.md)
- [Errores de la API](api/errors.md)
- [API — grading-promotion](api/grading-promotion.md)
- [API — identity-access](api/identity-access.md)
- [API del dominio institutions](api/institutions.md)
- [API · monitoring](api/monitoring.md)
- [API de apoyo al estudiante (autorreportes y bienestar)](api/student-support.md)

## docs/architecture

- [Decisiones de arquitectura](architecture/architectural-decisions.md)
- [Componentes (C4 nivel 3)](architecture/components.md)
- [Contenedores (C4 nivel 2)](architecture/containers.md)
- [Dependencias](architecture/dependencies.md)
- [Visión general de la arquitectura](architecture/overview.md)
- [Contexto del sistema (C4 nivel 1)](architecture/system-context.md)

## docs/audit

- [Informe final de la documentación](audit/documentation-report.md)
- [Cobertura de revisión de archivos](audit/file-review-coverage.md)
- [Deuda técnica y hallazgos no relacionados con seguridad](audit/technical-debt.md)
- [Matriz de trazabilidad](audit/traceability-matrix.md)

## docs/audits

- [Auditoría de clean code y buenas prácticas — PR #4](audits/11-12-2026-clean-code-audit.md)
- [Auditoría de código NestJS](audits/11-12-2026-nestjs-code-audit.md)
- [Auditoría del backend al 14 de diciembre de 2026](audits/14-12-2026-estado-mvp.md)
- [Auditoría previa a HU-21: administración de usuarios y permisos](audits/14-12-2026-hu-21-usuarios-permisos-audit.md)
- [Historias de usuario frente al diseño funcional v1.0](audits/14-12-2026-hu-vs-diseno-funcional.md)
- [Auditorías](audits/README.md)

## docs/business

- [Actores](business/actors.md)
- [Reglas de negocio transversales](business/business-rules.md)
- [Glosario](business/glossary.md)
- [Beca de tu Vida: visión general](business/overview.md)

## docs/business/domains

- [Seguimiento académico](business/domains/academic-tracking.md)
- [Becarios](business/domains/beneficiaries.md)
- [Condonación](business/domains/condonation.md)
- [Modelos de calificación y promoción](business/domains/grading-promotion.md)
- [Identidad y acceso](business/domains/identity-access.md)
- [Instituciones](business/domains/institutions.md)
- [Monitoreo](business/domains/monitoring.md)
- [Acompañamiento al estudiante](business/domains/student-support.md)

## docs/changelog

- [Changelog](changelog/README.md)

## docs/changelog/history

- [Changelog — 10/12/2026](changelog/history/10-12-2026-changelog.md)
- [Changelog — 11/12/2026](changelog/history/11-12-2026-changelog.md)
- [Changelog — 12/12/2026](changelog/history/12-12-2026-changelog.md)
- [Changelog — 13/12/2026](changelog/history/13-12-2026-changelog.md)
- [Changelog — 14/12/2026](changelog/history/14-12-2026-changelog.md)
- [Changelog — 15/12/2026](changelog/history/15-12-2026-changelog.md)

## docs/changelog/unreleased

- [docs/reorganize-repo](changelog/unreleased/docs-reorganize-repo.md)
- [docs/reverse-engineering](changelog/unreleased/docs-reverse-engineering.md)
- [feat/hu-15-condonation-plan](changelog/unreleased/feat-hu-15-condonation-plan.md)
- [feature/56-risk-engine](changelog/unreleased/feature-56-risk-engine.md)
- [feature/Reports-and-Exports](changelog/unreleased/feature-Reports-and-Exports.md)
- [feature/bdv-010-tracking-closure](changelog/unreleased/feature-bdv-010-tracking-closure.md)
- [feature/bdv-011-promotions](changelog/unreleased/feature-bdv-011-promotions.md)
- [feature/hu-06-beneficiary-completion](changelog/unreleased/feature-hu-06-beneficiary-completion.md)
- [feature/hu-08-seguimiento-academico](changelog/unreleased/feature-hu-08-seguimiento-academico.md)
- [feature/hu-12-wellbeing-life-project](changelog/unreleased/feature-hu-12-wellbeing-life-project.md)
- [feature/hu-14-student-self-reports](changelog/unreleased/feature-hu-14-student-self-reports.md)
- [feature/hu-16-evidences-mvp](changelog/unreleased/feature-hu-16-evidences-mvp.md)
- [feature/mvp-pendientes](changelog/unreleased/feature-mvp-pendientes.md)
- [fix/dev-cors-any-port](changelog/unreleased/fix-dev-cors-any-port.md)
- [fix/mvp-existing-routes](changelog/unreleased/fix-mvp-existing-routes.md)
- [perf/api-hot-paths](changelog/unreleased/perf-api-hot-paths.md)
- [refactor/api-hot-paths](changelog/unreleased/refactor-api-hot-paths.md)
- [refactor/app-folder](changelog/unreleased/refactor-app-folder.md)

## docs/database

- [Base de datos de bdv-backend](database/README.md)
- [Diccionario de datos](database/data-dictionary.md)
- [Modelo de datos](database/data-model.md)
- [Entidades](database/entities.md)
- [Migraciones y semillas](database/migrations.md)
- [Transacciones y concurrencia](database/transactions.md)

## docs/development

- [Flujo de contribución](development/contributing.md)
- [Convenciones de código](development/conventions.md)
- [Puesta en marcha](development/setup.md)

## docs/diagrams/architecture

- [C4 nivel 3: componentes de la API](diagrams/architecture/c4-components.md)
- [C4 nivel 2: contenedores](diagrams/architecture/c4-containers.md)
- [C4 nivel 1: contexto](diagrams/architecture/c4-context.md)
- [Diagrama de clases: puertos, DAO y adaptadores](diagrams/architecture/class-diagram.md)
- [Flujos de datos](diagrams/architecture/data-flow.md)
- [Diagrama de despliegue](diagrams/architecture/deployment.md)
- [Diagrama de dependencias entre módulos](diagrams/architecture/module-dependencies.md)
- [Patrones aplicados](diagrams/architecture/patterns.md)

## docs/diagrams/database

- [Diagrama entidad-relación: esquema `public`](diagrams/database/er-public.md)
- [Diagrama entidad-relación: esquemas de IES (`ies_*`)](diagrams/database/er-tenant.md)

## docs/diagrams/security

- [Autenticación](diagrams/security/authentication.md)
- [Autorización](diagrams/security/authorization.md)
- [Ciclo de vida de la sesión](diagrams/security/session-lifecycle.md)
- [Límites de confianza](diagrams/security/trust-boundaries.md)

## docs/diagrams/use-cases

- [academic-tracking.puml](diagrams/use-cases/academic-tracking.puml)
- [beneficiaries.puml](diagrams/use-cases/beneficiaries.puml)
- [condonation.puml](diagrams/use-cases/condonation.puml)
- [grading-promotion.puml](diagrams/use-cases/grading-promotion.puml)
- [identity-access.puml](diagrams/use-cases/identity-access.puml)
- [institutions.puml](diagrams/use-cases/institutions.puml)
- [monitoring.puml](diagrams/use-cases/monitoring.puml)
- [student-support.puml](diagrams/use-cases/student-support.puml)

## docs/diseno-funcional

- [BECA DE TU VIDA](diseno-funcional/diseno-funcional-v1.0.md)
- [diseno-funcional-v1.0.pdf](diseno-funcional/diseno-funcional-v1.0.pdf)

## docs/features

- [Funcionalidades por dominio](features/README.md)

## docs/features/academic-tracking

- [Solicitud de cierre, cierre y devolución](features/academic-tracking/closure-workflow.md)
- [Corrección de notas enviadas e historial](features/academic-tracking/cutoff-correction-history.md)
- [Registro de notas por corte o componente](features/academic-tracking/cutoff-grades.md)
- [Cálculo de notas, estado académico y advertencias](features/academic-tracking/grade-calculation.md)
- [Métricas de la ficha e inglés extracurricular](features/academic-tracking/metrics-english.md)
- [Apertura de fichas de seguimiento](features/academic-tracking/record-creation.md)
- [Consulta de fichas y consolidado](features/academic-tracking/record-query.md)

## docs/features/beneficiaries

- [Importación masiva de beneficiarios desde Excel](features/beneficiaries/bulk-import.md)
- [Registro individual de beneficiarios](features/beneficiaries/registration.md)
- [Consulta de beneficiarios (lista y detalle)](features/beneficiaries/search-and-detail.md)
- [Estados del beneficiario](features/beneficiaries/status-lifecycle.md)
- [Cuentas de estudiante del beneficiario](features/beneficiaries/student-accounts.md)
- [Actualización de datos y corrección de matrícula](features/beneficiaries/update.md)

## docs/features/condonation

- [Catálogo de actividades de condonación](features/condonation/activity-catalog.md)
- [Consulta y descarga de evidencias](features/condonation/evidence-access.md)
- [Revisión de evidencias](features/condonation/evidence-review.md)
- [Subida de evidencias](features/condonation/evidence-upload.md)
- [Almacenamiento privado de archivos](features/condonation/file-storage.md)
- [Cierre de condonación](features/condonation/plan-closure.md)
- [Ejecución, informe y evaluación del plan](features/condonation/plan-execution-and-evaluation.md)
- [Propuesta y consulta de planes de condonación](features/condonation/plan-proposal.md)
- [Envío y revisión de planes](features/condonation/plan-review.md)

## docs/features/grading-promotion

- [Asignación de modelos a IES y programas](features/grading-promotion/grading-model-assignment.md)
- [Catálogo de modelos de calificación (plantillas, creación y consulta)](features/grading-promotion/grading-model-catalog.md)
- [Edición, publicación y revisión de versiones de modelos](features/grading-promotion/grading-model-versioning.md)
- [Plan de mejora por no promoción](features/grading-promotion/improvement-plan.md)
- [Evaluación de promoción y ajuste manual](features/grading-promotion/promotion-evaluation.md)
- [Excepciones de promoción](features/grading-promotion/promotion-exceptions.md)
- [Ejecución de promociones e historial](features/grading-promotion/promotion-execution.md)

## docs/features/identity-access

- [Usuario actual y control de acceso (autenticación, permisos y alcance)](features/identity-access/access-control.md)
- [Bitácora de auditoría](features/identity-access/audit-log.md)
- [Envío de correo transaccional](features/identity-access/email-delivery.md)
- [Recuperación y definición de contraseña](features/identity-access/password-recovery.md)
- [Autenticación y sesiones (login, token de acceso, cierre de sesión)](features/identity-access/session-authentication.md)
- [Administración de usuarios (HU-21)](features/identity-access/user-management.md)

## docs/features/institutions

- [Apertura, cierre y reapertura de periodos](features/institutions/academic-period-lifecycle.md)
- [Registro y edición de periodos académicos](features/institutions/academic-period-management.md)
- [Consulta de periodos y de su configuración por IES](features/institutions/academic-period-query.md)
- [Activación automática de IES al asignar un modelo](features/institutions/ies-automatic-activation.md)
- [Consulta de IES](features/institutions/ies-query.md)
- [Registro de IES](features/institutions/ies-registration.md)
- [Actualización y cambio de estado de IES](features/institutions/ies-update.md)
- [Prórroga del plazo de notas por IES](features/institutions/period-deadline-extension.md)
- [Solicitud, aprobación y rechazo de cierre por IES](features/institutions/period-ies-closure.md)
- [Gestión de programas académicos](features/institutions/program-management.md)
- [Consulta de programas y totales](features/institutions/program-query.md)

## docs/features/monitoring

- [Acciones sobre alertas](features/monitoring/alert-actions.md)
- [Alertas y su ciclo de vida](features/monitoring/alerts.md)
- [Analítica del tablero](features/monitoring/dashboard-analytics.md)
- [Barrido de registros faltantes](features/monitoring/missing-record-alerts.md)
- [Notificaciones por correo y eventos](features/monitoring/notifications.md)
- [Solicitud y descarga de informes](features/monitoring/report-exports.md)
- [Generación en segundo plano de informes XLSX](features/monitoring/report-generation.md)
- [Consulta, explicación y recálculo de riesgo](features/monitoring/risk-assessments.md)
- [Motor de cálculo de riesgo](features/monitoring/risk-engine.md)
- [Políticas de riesgo](features/monitoring/risk-policies.md)
- [Semáforo de estudiantes](features/monitoring/student-risk-board.md)

## docs/features/student-support

- [Exportación de autorreportes a XLSX](features/student-support/self-report-export.md)
- [Banco de preguntas y versiones del formulario de autorreporte](features/student-support/self-report-forms.md)
- [Consulta de autorreportes](features/student-support/self-report-queries.md)
- [Disponibilidad y envío del autorreporte](features/student-support/self-report-submission.md)
- [Frecuencia de registro de bienestar](features/student-support/wellbeing-frequency.md)
- [Indicadores de bienestar y proyecto de vida](features/student-support/wellbeing-indicators.md)

## docs/guides

- [Almacenamiento de archivos](guides/almacenamiento-archivos.md)
- [Datos de demostración de La Beca de tu Vida](guides/demo-beca-de-tu-vida.md)
- [Reglas del diseño funcional y la base de datos](guides/reglas-diseno-base-de-datos.md)

## docs/infrastructure

- [Infraestructura](infrastructure/README.md)
- [CI/CD y calidad](infrastructure/ci-cd.md)
- [Despliegue](infrastructure/deployment.md)
- [Entornos y variables](infrastructure/environments.md)
- [Observabilidad](infrastructure/observability.md)

## docs/security

- [Seguridad de bdv-backend](security/README.md)
- [Autenticación](security/authentication.md)
- [Autorización](security/authorization.md)
- [Matriz de acceso por endpoint](security/endpoint-access-matrix.md)
- [Roles y permisos](security/roles-permissions.md)
- [Matriz de controles de seguridad](security/security-controls.md)
- [Inventario consolidado de hallazgos de seguridad](security/security-findings.md)
- [Gestión de sesiones, tokens, cookies, CSRF y CORS](security/session-management.md)
- [Modelo de amenazas (STRIDE)](security/threat-model.md)

## docs/testing

- [Pruebas](testing/README.md)
- [Huecos de cobertura](testing/coverage-gaps.md)
- [Estrategia de pruebas](testing/strategy.md)
- [Casos de prueba de plataforma](testing/test-cases.md)

## docs/use-cases

- [Índice de casos de uso](use-cases/README.md)

## docs/use-cases/academic-tracking

- [UC-060 Abrir ficha de seguimiento](use-cases/academic-tracking/UC-060-open-tracking-record.md)
- [UC-061 Generar fichas al abrir un periodo](use-cases/academic-tracking/UC-061-generate-records-on-period-opened.md)
- [UC-062 Crear o alinear ficha por promoción](use-cases/academic-tracking/UC-062-align-record-on-promotion.md)
- [UC-063 Consultar el consolidado de seguimiento](use-cases/academic-tracking/UC-063-list-consolidated-tracking.md)
- [UC-064 Consultar una ficha](use-cases/academic-tracking/UC-064-view-tracking-record.md)
- [UC-065 Registrar o enviar nota de corte](use-cases/academic-tracking/UC-065-register-cutoff-grade.md)
- [UC-066 Corregir una nota enviada](use-cases/academic-tracking/UC-066-correct-submitted-grade.md)
- [UC-067 Consultar el historial de una nota](use-cases/academic-tracking/UC-067-view-grade-history.md)
- [UC-068 Actualizar métricas e inglés](use-cases/academic-tracking/UC-068-update-metrics-and-english.md)
- [UC-069 Calcular notas, estado y advertencias](use-cases/academic-tracking/UC-069-calculate-grades-and-status.md)
- [UC-070 Solicitar el cierre de una ficha](use-cases/academic-tracking/UC-070-request-record-closure.md)
- [UC-071 Aprobar y cerrar una ficha](use-cases/academic-tracking/UC-071-approve-and-close-record.md)
- [UC-072 Devolver una ficha para corrección](use-cases/academic-tracking/UC-072-return-record-for-correction.md)

## docs/use-cases/beneficiaries

- [UC-040 Registrar beneficiario](use-cases/beneficiaries/UC-040-register-beneficiary.md)
- [UC-041 Listar beneficiarios](use-cases/beneficiaries/UC-041-list-beneficiaries.md)
- [UC-042 Ver detalle de un beneficiario](use-cases/beneficiaries/UC-042-get-beneficiary.md)
- [UC-043 Actualizar datos del beneficiario](use-cases/beneficiaries/UC-043-update-beneficiary.md)
- [UC-044 Corregir matrícula](use-cases/beneficiaries/UC-044-correct-enrollment.md)
- [UC-045 Cambiar estado](use-cases/beneficiaries/UC-045-change-status.md)
- [UC-046 Revertir pérdida del beneficio](use-cases/beneficiaries/UC-046-reverse-benefit-loss.md)
- [UC-047 Aplicar el resultado de la promoción](use-cases/beneficiaries/UC-047-apply-promotion-outcome.md)
- [UC-048 Revisar libro de importación](use-cases/beneficiaries/UC-048-review-import-workbook.md)
- [UC-049 Importar beneficiarios](use-cases/beneficiaries/UC-049-import-beneficiaries.md)
- [UC-050 Provisionar la cuenta de estudiante](use-cases/beneficiaries/UC-050-provision-student-account.md)

## docs/use-cases/condonation

- [UC-120 — Listar el catálogo de actividades](use-cases/condonation/UC-120-list-activity-catalog.md)
- [UC-121 — Crear un plan de condonación](use-cases/condonation/UC-121-create-condonation-plan.md)
- [UC-122 — Corregir un plan](use-cases/condonation/UC-122-correct-condonation-plan.md)
- [UC-123 — Listar planes](use-cases/condonation/UC-123-list-condonation-plans.md)
- [UC-124 — Consultar un plan](use-cases/condonation/UC-124-get-condonation-plan.md)
- [UC-125 — Consultar versiones de un plan](use-cases/condonation/UC-125-list-plan-versions.md)
- [UC-126 — Enviar un plan a revisión](use-cases/condonation/UC-126-submit-plan-for-review.md)
- [UC-127 — Aprobar o rechazar un plan](use-cases/condonation/UC-127-review-condonation-plan.md)
- [UC-128 — Registrar una actividad ejecutada](use-cases/condonation/UC-128-record-plan-activity.md)
- [UC-129 — Presentar el informe de actividades](use-cases/condonation/UC-129-submit-activity-report.md)
- [UC-130 — Evaluar el informe](use-cases/condonation/UC-130-evaluate-activity-report.md)
- [UC-131 — Certificar y condonar](use-cases/condonation/UC-131-close-condonation.md)
- [UC-132 — Consultar la constancia de cierre](use-cases/condonation/UC-132-read-closing-record.md)
- [UC-133 — Subir una evidencia](use-cases/condonation/UC-133-upload-evidence.md)
- [UC-134 — Listar evidencias](use-cases/condonation/UC-134-list-evidences.md)
- [UC-135 — Consultar una evidencia](use-cases/condonation/UC-135-get-evidence.md)
- [UC-136 — Descargar el archivo](use-cases/condonation/UC-136-download-evidence-file.md)
- [UC-137 — Revisar una evidencia](use-cases/condonation/UC-137-review-evidence.md)
- [UC-138 — Custodiar un archivo privado](use-cases/condonation/UC-138-store-private-file.md)

## docs/use-cases/grading-promotion

- [UC-080 — Consultar plantillas de modelos](use-cases/grading-promotion/UC-080-list-grading-model-templates.md)
- [UC-081 — Crear modelo de calificación](use-cases/grading-promotion/UC-081-create-grading-model.md)
- [UC-082 — Consultar catálogo de modelos y versiones](use-cases/grading-promotion/UC-082-browse-grading-model-catalog.md)
- [UC-083 — Editar versión en borrador](use-cases/grading-promotion/UC-083-edit-draft-grading-model-version.md)
- [UC-084 — Publicar versión](use-cases/grading-promotion/UC-084-publish-grading-model-version.md)
- [UC-085 — Crear nueva versión desde la publicada](use-cases/grading-promotion/UC-085-revise-published-grading-model.md)
- [UC-086 — Asignar versión a IES o programa](use-cases/grading-promotion/UC-086-assign-grading-model-version.md)
- [UC-087 — Consultar asignaciones de una IES](use-cases/grading-promotion/UC-087-view-grading-model-assignments.md)
- [UC-088 — Evaluar promoción de un periodo cerrado](use-cases/grading-promotion/UC-088-evaluate-promotion.md)
- [UC-089 — Consultar evaluaciones de promoción](use-cases/grading-promotion/UC-089-view-promotion-evaluations.md)
- [UC-090 — Ajustar clasificación manualmente](use-cases/grading-promotion/UC-090-adjust-promotion-evaluation.md)
- [UC-091 — Solicitar excepción de promoción](use-cases/grading-promotion/UC-091-request-promotion-exception.md)
- [UC-092 — Consultar excepciones](use-cases/grading-promotion/UC-092-view-promotion-exceptions.md)
- [UC-093 — Aprobar o rechazar excepción](use-cases/grading-promotion/UC-093-review-promotion-exception.md)
- [UC-094 — Ejecutar promoción individual o masiva](use-cases/grading-promotion/UC-094-execute-promotion.md)
- [UC-095 — Consultar historial de promociones](use-cases/grading-promotion/UC-095-view-promotion-history.md)
- [UC-096 — Consultar plan de mejora](use-cases/grading-promotion/UC-096-read-improvement-plan.md)
- [UC-097 — Evaluar automáticamente al cerrar un periodo](use-cases/grading-promotion/UC-097-evaluate-on-period-closure.md)

## docs/use-cases/identity-access

- [UC-001 — Iniciar sesión](use-cases/identity-access/UC-001-sign-in.md)
- [UC-002 — Obtener token de acceso](use-cases/identity-access/UC-002-issue-access-token.md)
- [UC-003 — Cerrar sesión](use-cases/identity-access/UC-003-sign-out.md)
- [UC-004 — Consultar usuario actual](use-cases/identity-access/UC-004-get-current-user.md)
- [UC-005 — Solicitar recuperación de contraseña](use-cases/identity-access/UC-005-request-password-reset.md)
- [UC-006 — Restablecer o definir contraseña](use-cases/identity-access/UC-006-reset-password.md)
- [UC-007 — Crear usuario](use-cases/identity-access/UC-007-create-user.md)
- [UC-008 — Listar usuarios](use-cases/identity-access/UC-008-list-users.md)
- [UC-009 — Consultar usuario](use-cases/identity-access/UC-009-get-user.md)
- [UC-010 — Actualizar usuario](use-cases/identity-access/UC-010-update-user.md)
- [UC-011 — Activar o desactivar usuario](use-cases/identity-access/UC-011-change-user-status.md)
- [UC-012 — Enviar correo transaccional](use-cases/identity-access/UC-012-send-transactional-email.md)
- [UC-013 — Consultar bitácora](use-cases/identity-access/UC-013-query-audit-log.md)
- [UC-014 — Registrar operación en bitácora](use-cases/identity-access/UC-014-record-audit-entry.md)

## docs/use-cases/institutions

- [UC-020 — Registrar IES](use-cases/institutions/UC-020-register-ies.md)
- [UC-021 — Consultar IES](use-cases/institutions/UC-021-view-ies.md)
- [UC-022 — Actualizar datos y estado de IES](use-cases/institutions/UC-022-update-ies.md)
- [UC-023 — Activar IES al asignar modelo](use-cases/institutions/UC-023-activate-ies-on-grading-model.md)
- [UC-024 — Registrar programa académico](use-cases/institutions/UC-024-register-program.md)
- [UC-025 — Editar programa académico](use-cases/institutions/UC-025-update-program.md)
- [UC-026 — Activar o desactivar programa](use-cases/institutions/UC-026-change-program-status.md)
- [UC-027 — Consultar programas](use-cases/institutions/UC-027-view-programs.md)
- [UC-028 — Consultar totales de programas](use-cases/institutions/UC-028-view-program-stats.md)
- [UC-029 — Registrar periodo académico](use-cases/institutions/UC-029-create-academic-period.md)
- [UC-030 — Editar periodo académico](use-cases/institutions/UC-030-update-academic-period.md)
- [UC-031 — Consultar periodos académicos](use-cases/institutions/UC-031-view-academic-periods.md)
- [UC-032 — Abrir periodo](use-cases/institutions/UC-032-open-academic-period.md)
- [UC-033 — Cerrar periodo](use-cases/institutions/UC-033-close-academic-period.md)
- [UC-034 — Reabrir periodo](use-cases/institutions/UC-034-reopen-academic-period.md)
- [UC-035 — Consultar configuración por IES de un periodo](use-cases/institutions/UC-035-view-period-ies-settings.md)
- [UC-036 — Prorrogar plazo de notas de una IES](use-cases/institutions/UC-036-extend-ies-deadline.md)
- [UC-037 — Solicitar cierre del periodo por IES](use-cases/institutions/UC-037-request-ies-closure.md)
- [UC-038 — Aprobar cierre por IES](use-cases/institutions/UC-038-approve-ies-closure.md)
- [UC-039 — Rechazar cierre por IES](use-cases/institutions/UC-039-reject-ies-closure.md)

## docs/use-cases/monitoring

- [UC-140 · Calcular riesgo automáticamente](use-cases/monitoring/UC-140-calculate-risk-automatically.md)
- [UC-141 · Recalcular riesgo manualmente](use-cases/monitoring/UC-141-recalculate-beneficiary-risk.md)
- [UC-142 · Consultar evaluaciones de riesgo](use-cases/monitoring/UC-142-view-risk-assessments.md)
- [UC-143 · Consultar la explicación del riesgo](use-cases/monitoring/UC-143-explain-risk-level.md)
- [UC-144 · Consultar política de riesgo](use-cases/monitoring/UC-144-view-risk-policy.md)
- [UC-145 · Configurar política de riesgo](use-cases/monitoring/UC-145-configure-risk-policy.md)
- [UC-146 · Listar alertas](use-cases/monitoring/UC-146-list-alerts.md)
- [UC-147 · Consultar historial de una alerta](use-cases/monitoring/UC-147-view-alert-history.md)
- [UC-148 · Cerrar una alerta](use-cases/monitoring/UC-148-close-alert.md)
- [UC-149 · Abrir, actualizar o cerrar la alerta de riesgo](use-cases/monitoring/UC-149-synchronize-risk-alert.md)
- [UC-150 · Detectar cortes y autorreportes faltantes](use-cases/monitoring/UC-150-detect-missing-records.md)
- [UC-151 · Listar acciones de una alerta](use-cases/monitoring/UC-151-list-alert-actions.md)
- [UC-152 · Registrar una acción de seguimiento](use-cases/monitoring/UC-152-add-alert-action.md)
- [UC-153 · Actualizar o completar una acción](use-cases/monitoring/UC-153-update-alert-action.md)
- [UC-154 · Consultar el tablero de acciones](use-cases/monitoring/UC-154-view-action-board.md)
- [UC-155 · Notificar alertas por correo](use-cases/monitoring/UC-155-notify-new-alerts.md)
- [UC-156 · Recordar autorreportes](use-cases/monitoring/UC-156-remind-self-reports.md)
- [UC-157 · Notificar plazos al abrir un periodo](use-cases/monitoring/UC-157-notify-period-deadlines.md)
- [UC-158 · Ver el semáforo de estudiantes](use-cases/monitoring/UC-158-view-student-risk-board.md)
- [UC-159 · Consultar la analítica del tablero](use-cases/monitoring/UC-159-view-dashboard-analytics.md)
- [UC-160 · Solicitar un informe](use-cases/monitoring/UC-160-request-report-export.md)
- [UC-161 · Consultar mis informes](use-cases/monitoring/UC-161-view-report-exports.md)
- [UC-162 · Descargar un informe](use-cases/monitoring/UC-162-download-report.md)
- [UC-163 · Generar el archivo del informe](use-cases/monitoring/UC-163-generate-report-file.md)
- [UC-164 · Expirar archivos de informes](use-cases/monitoring/UC-164-expire-report-files.md)

## docs/use-cases/student-support

- [UC-100 Consultar el banco de preguntas](use-cases/student-support/UC-100-browse-question-bank.md)
- [UC-101 Consultar versiones del formulario](use-cases/student-support/UC-101-browse-form-versions.md)
- [UC-102 Publicar una versión del formulario](use-cases/student-support/UC-102-publish-form-version.md)
- [UC-103 Consultar disponibilidad del autorreporte](use-cases/student-support/UC-103-check-self-report-availability.md)
- [UC-104 Enviar autorreporte](use-cases/student-support/UC-104-submit-self-report.md)
- [UC-105 Listar autorreportes](use-cases/student-support/UC-105-list-self-reports.md)
- [UC-106 Ver el detalle de un autorreporte](use-cases/student-support/UC-106-view-self-report.md)
- [UC-107 Exportar autorreportes a XLSX](use-cases/student-support/UC-107-export-self-reports.md)
- [UC-110 Consultar frecuencia de bienestar](use-cases/student-support/UC-110-view-wellbeing-frequency.md)
- [UC-111 Configurar frecuencia de bienestar](use-cases/student-support/UC-111-configure-wellbeing-frequency.md)
- [UC-112 Registrar indicador de bienestar](use-cases/student-support/UC-112-register-wellbeing-indicator.md)
- [UC-113 Corregir indicador de bienestar](use-cases/student-support/UC-113-correct-wellbeing-indicator.md)
- [UC-114 Listar indicadores de una ficha](use-cases/student-support/UC-114-list-record-indicators.md)
- [UC-115 Ver un indicador](use-cases/student-support/UC-115-view-wellbeing-indicator.md)
- [UC-116 Consultar historial de bienestar](use-cases/student-support/UC-116-view-wellbeing-history.md)
