# Funcionalidades por dominio

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.
> Documento generado a partir de la revisión del código.

## Identidad y acceso

| Funcionalidad                                                                   | Estado                    | Actores             | Casos de uso                           |
| ------------------------------------------------------------------------------- | ------------------------- | ------------------- | -------------------------------------- |
| [Autenticación y sesiones](identity-access/session-authentication.md)           | Implementado              | Todos los roles     | UC-001, UC-002, UC-003                 |
| [Usuario actual y control de acceso](identity-access/access-control.md)         | Implementado              | Usuario autenticado | UC-004                                 |
| [Recuperación y definición de contraseña](identity-access/password-recovery.md) | Parcialmente implementado | Titular             | UC-005, UC-006                         |
| [Administración de usuarios](identity-access/user-management.md)                | Implementado              | ADMIN               | UC-007, UC-008, UC-009, UC-010, UC-011 |
| [Envío de correo transaccional](identity-access/email-delivery.md)              | Implementado              | Sistema             | UC-012                                 |
| [Bitácora de auditoría](identity-access/audit-log.md)                           | Implementado              | ADMIN, Sistema      | UC-013, UC-014                         |

## Instituciones, programas y periodos

| Funcionalidad                                                                         | Estado       | Actores                                  | Casos de uso           |
| ------------------------------------------------------------------------------------- | ------------ | ---------------------------------------- | ---------------------- |
| [Registro de IES](institutions/ies-registration.md)                                   | Implementado | ADMIN                                    | UC-020                 |
| [Consulta de IES](institutions/ies-query.md)                                          | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | UC-021                 |
| [Actualización y estado de IES](institutions/ies-update.md)                           | Implementado | ADMIN                                    | UC-022                 |
| [Activación automática de IES](institutions/ies-automatic-activation.md)              | Implementado | Sistema                                  | UC-023                 |
| [Gestión de programas](institutions/program-management.md)                            | Implementado | ADMIN                                    | UC-024, UC-025, UC-026 |
| [Consulta de programas y totales](institutions/program-query.md)                      | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | UC-027, UC-028         |
| [Registro y edición de periodos](institutions/academic-period-management.md)          | Implementado | ADMIN                                    | UC-029, UC-030         |
| [Consulta de periodos y configuración por IES](institutions/academic-period-query.md) | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | UC-031, UC-035         |
| [Apertura, cierre y reapertura](institutions/academic-period-lifecycle.md)            | Implementado | ADMIN                                    | UC-032, UC-033, UC-034 |
| [Prórroga por IES](institutions/period-deadline-extension.md)                         | Implementado | ADMIN                                    | UC-036                 |
| [Cierre por IES](institutions/period-ies-closure.md)                                  | Implementado | IES_OPERATOR, ADMIN                      | UC-037, UC-038, UC-039 |

## Beneficiarios

| Funcionalidad                                                      | Estado       | Actores                         | Casos de uso           |
| ------------------------------------------------------------------ | ------------ | ------------------------------- | ---------------------- |
| [Registro individual](beneficiaries/registration.md)               | Implementado | ADMIN, IES_OPERATOR             | UC-040                 |
| [Consulta de beneficiarios](beneficiaries/search-and-detail.md)    | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR | UC-041, UC-042         |
| [Actualizacion y correccion de matricula](beneficiaries/update.md) | Implementado | ADMIN, IES_OPERATOR             | UC-043, UC-044         |
| [Estados del beneficiario](beneficiaries/status-lifecycle.md)      | Implementado | ADMIN, IES_OPERATOR, SUPERVISOR | UC-045, UC-046, UC-047 |
| [Importacion masiva desde Excel](beneficiaries/bulk-import.md)     | Implementado | ADMIN, IES_OPERATOR             | UC-048, UC-049         |
| [Cuentas de estudiante](beneficiaries/student-accounts.md)         | Implementado | Sistema, Estudiante             | UC-050                 |

## Seguimiento académico

| Funcionalidad                                                                     | Estado       | Actores                                             | Casos de uso           |
| --------------------------------------------------------------------------------- | ------------ | --------------------------------------------------- | ---------------------- |
| [Apertura de fichas](academic-tracking/record-creation.md)                        | Implementado | Operador IES, Sistema                               | UC-060, UC-061, UC-062 |
| [Consulta y consolidado](academic-tracking/record-query.md)                       | Implementado | Administrador, Supervisor, Operador IES, Estudiante | UC-063, UC-064         |
| [Registro de notas por corte](academic-tracking/cutoff-grades.md)                 | Implementado | Operador IES                                        | UC-065                 |
| [Corrección e historial de notas](academic-tracking/cutoff-correction-history.md) | Implementado | Administrador, Supervisor, Operador IES, Estudiante | UC-066, UC-067         |
| [Métricas e inglés](academic-tracking/metrics-english.md)                         | Implementado | Operador IES                                        | UC-068                 |
| [Cálculo de estado y advertencias](academic-tracking/grade-calculation.md)        | Implementado | Sistema                                             | UC-069                 |
| [Cierre y devolución](academic-tracking/closure-workflow.md)                      | Implementado | Operador IES, Administrador                         | UC-070, UC-071, UC-072 |

## Modelos de calificación y promoción

| Funcionalidad                                                                            | Estado                    | Actores                                             | Casos de uso                   |
| ---------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------- | ------------------------------ |
| [Catálogo de modelos de calificación](grading-promotion/grading-model-catalog.md)        | Implementado              | Administrador, Operador IES, autenticados           | UC-080, UC-081, UC-082         |
| [Versionado y publicación de modelos](grading-promotion/grading-model-versioning.md)     | Implementado              | Administrador                                       | UC-083, UC-084, UC-085         |
| [Asignación de modelos a IES y programas](grading-promotion/grading-model-assignment.md) | Parcialmente implementado | Administrador, Operador IES                         | UC-086, UC-087                 |
| [Evaluación y ajuste de promoción](grading-promotion/promotion-evaluation.md)            | Implementado              | Administrador, Operador IES, Supervisor, Sistema    | UC-088, UC-089, UC-090, UC-097 |
| [Excepciones de promoción](grading-promotion/promotion-exceptions.md)                    | Implementado              | Administrador, Operador IES, Supervisor             | UC-091, UC-092, UC-093         |
| [Ejecución e historial de promociones](grading-promotion/promotion-execution.md)         | Implementado              | Administrador, Operador IES, Supervisor, Estudiante | UC-094, UC-095                 |
| [Plan de mejora](grading-promotion/improvement-plan.md)                                  | Implementado              | Administrador, Supervisor, Operador IES, Estudiante | UC-096                         |

## Autorreportes y bienestar

| Funcionalidad                                                                          | Estado                    | Actores                                  | Casos de uso                           |
| -------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------- | -------------------------------------- |
| [Banco y versiones del formulario](student-support/self-report-forms.md)               | Parcialmente implementado | ADMIN                                    | UC-100, UC-101, UC-102                 |
| [Disponibilidad y envío del autorreporte](student-support/self-report-submission.md)   | Parcialmente implementado | STUDENT                                  | UC-103, UC-104                         |
| [Consulta de autorreportes](student-support/self-report-queries.md)                    | Implementado              | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | UC-105, UC-106                         |
| [Exportación de autorreportes](student-support/self-report-export.md)                  | Implementado              | ADMIN, SUPERVISOR, IES_OPERATOR          | UC-107                                 |
| [Frecuencia de bienestar](student-support/wellbeing-frequency.md)                      | Implementado              | ADMIN, IES_OPERATOR                      | UC-110, UC-111                         |
| [Indicadores de bienestar y proyecto de vida](student-support/wellbeing-indicators.md) | Implementado              | ADMIN, IES_OPERATOR                      | UC-112, UC-113, UC-114, UC-115, UC-116 |

## Condonación y evidencias

| Funcionalidad                                                                            | Estado                                                                                     | Actores                                                             | Casos de uso                       |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | ---------------------------------- |
| [Catálogo de actividades de condonación](condonation/activity-catalog.md)                | Implementado                                                                               | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT                            | UC-120                             |
| [Propuesta y consulta de planes de condonación](condonation/plan-proposal.md)            | Implementado                                                                               | IES_OPERATOR, STUDENT, ADMIN, SUPERVISOR                            | UC-121;UC-122;UC-123;UC-124;UC-125 |
| [Envío y revisión de planes](condonation/plan-review.md)                                 | Implementado                                                                               | IES_OPERATOR, ADMIN, SUPERVISOR                                     | UC-126;UC-127                      |
| [Ejecución, informe y evaluación del plan](condonation/plan-execution-and-evaluation.md) | Parcialmente implementado (se registran ejecuciones pero no se pueden consultar, F-CON-07) | IES_OPERATOR, STUDENT, ADMIN, SUPERVISOR                            | UC-128;UC-129;UC-130               |
| [Cierre de condonación](condonation/plan-closure.md)                                     | Parcialmente implementado (bloqueos sin salida, F-CON-03)                                  | ADMIN (emite); ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT (consultan) | UC-131;UC-132                      |
| [Subida de evidencias](condonation/evidence-upload.md)                                   | Implementado (con filtros de contenido eludibles, F-CON-01 y F-CON-02)                     | ADMIN, IES_OPERATOR, STUDENT                                        | UC-133                             |
| [Consulta y descarga de evidencias](condonation/evidence-access.md)                      | Implementado                                                                               | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT                            | UC-134;UC-135;UC-136               |
| [Revisión de evidencias](condonation/evidence-review.md)                                 | Implementado                                                                               | ADMIN, SUPERVISOR                                                   | UC-137                             |
| [Almacenamiento privado de archivos](condonation/file-storage.md)                        | Implementado                                                                               | Sistema                                                             | UC-138                             |

## Riesgo, alertas, tableros y reportes

| Funcionalidad                                                                   | Estado       | Actores                                  | Casos de uso                   |
| ------------------------------------------------------------------------------- | ------------ | ---------------------------------------- | ------------------------------ |
| [Motor de cálculo de riesgo](monitoring/risk-engine.md)                         | Implementado | Sistema                                  | UC-140                         |
| [Consulta, explicación y recálculo de riesgo](monitoring/risk-assessments.md)   | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | UC-141, UC-142, UC-143         |
| [Políticas de riesgo](monitoring/risk-policies.md)                              | Implementado | ADMIN, operador de BD (CLI)              | UC-144, UC-145                 |
| [Alertas y su ciclo de vida](monitoring/alerts.md)                              | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, Sistema | UC-146, UC-147, UC-148, UC-149 |
| [Barrido de registros faltantes](monitoring/missing-record-alerts.md)           | Implementado | Sistema                                  | UC-150                         |
| [Acciones sobre alertas](monitoring/alert-actions.md)                           | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR          | UC-151, UC-152, UC-153, UC-154 |
| [Notificaciones por correo y eventos](monitoring/notifications.md)              | Implementado | Sistema                                  | UC-155, UC-156, UC-157         |
| [Semáforo de estudiantes](monitoring/student-risk-board.md)                     | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR          | UC-158                         |
| [Analítica del tablero](monitoring/dashboard-analytics.md)                      | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT | UC-159                         |
| [Solicitud y descarga de informes](monitoring/report-exports.md)                | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR          | UC-160, UC-161, UC-162         |
| [Generación en segundo plano de informes XLSX](monitoring/report-generation.md) | Implementado | Sistema                                  | UC-163, UC-164                 |
