# Funcionalidades por dominio

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.
> Documento generado a partir de la revisión del código.

## Identidad y acceso

| Funcionalidad                                                                   | Estado       | Actores             |
| ------------------------------------------------------------------------------- | ------------ | ------------------- |
| [Autenticación y sesiones](identity-access/session-authentication.md)           | Implementado | Todos los roles     |
| [Usuario actual y control de acceso](identity-access/access-control.md)         | Implementado | Usuario autenticado |
| [Recuperación y definición de contraseña](identity-access/password-recovery.md) | Implementado | Titular             |
| [Administración de usuarios](identity-access/user-management.md)                | Implementado | ADMIN               |
| [Envío de correo transaccional](identity-access/email-delivery.md)              | Implementado | Sistema             |
| [Bitácora de auditoría](identity-access/audit-log.md)                           | Implementado | ADMIN, Sistema      |

## Instituciones, programas y periodos

| Funcionalidad                                                                         | Estado       | Actores                                  |
| ------------------------------------------------------------------------------------- | ------------ | ---------------------------------------- |
| [Registro de IES](institutions/ies-registration.md)                                   | Implementado | ADMIN                                    |
| [Consulta de IES](institutions/ies-query.md)                                          | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT |
| [Actualización y estado de IES](institutions/ies-update.md)                           | Implementado | ADMIN                                    |
| [Activación automática de IES](institutions/ies-automatic-activation.md)              | Implementado | Sistema                                  |
| [Gestión de programas](institutions/program-management.md)                            | Implementado | ADMIN                                    |
| [Consulta de programas y totales](institutions/program-query.md)                      | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT |
| [Registro y edición de periodos](institutions/academic-period-management.md)          | Implementado | ADMIN                                    |
| [Consulta de periodos y configuración por IES](institutions/academic-period-query.md) | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT |
| [Apertura, cierre y reapertura](institutions/academic-period-lifecycle.md)            | Implementado | ADMIN                                    |
| [Prórroga por IES](institutions/period-deadline-extension.md)                         | Implementado | ADMIN                                    |
| [Cierre por IES](institutions/period-ies-closure.md)                                  | Implementado | IES_OPERATOR, ADMIN                      |

## Beneficiarios

| Funcionalidad                                                      | Estado       | Actores                         |
| ------------------------------------------------------------------ | ------------ | ------------------------------- |
| [Registro individual](beneficiaries/registration.md)               | Implementado | ADMIN, IES_OPERATOR             |
| [Consulta de beneficiarios](beneficiaries/search-and-detail.md)    | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR |
| [Actualizacion y correccion de matricula](beneficiaries/update.md) | Implementado | ADMIN, IES_OPERATOR             |
| [Estados del beneficiario](beneficiaries/status-lifecycle.md)      | Implementado | ADMIN, IES_OPERATOR, SUPERVISOR |
| [Importacion masiva desde Excel](beneficiaries/bulk-import.md)     | Implementado | ADMIN, IES_OPERATOR             |
| [Cuentas de estudiante](beneficiaries/student-accounts.md)         | Implementado | Sistema, Estudiante             |

## Seguimiento académico

| Funcionalidad                                                                     | Estado       | Actores                                             |
| --------------------------------------------------------------------------------- | ------------ | --------------------------------------------------- |
| [Apertura de fichas](academic-tracking/record-creation.md)                        | Implementado | Operador IES, Sistema                               |
| [Consulta y consolidado](academic-tracking/record-query.md)                       | Implementado | Administrador, Supervisor, Operador IES, Estudiante |
| [Registro de notas por corte](academic-tracking/cutoff-grades.md)                 | Implementado | Operador IES                                        |
| [Corrección e historial de notas](academic-tracking/cutoff-correction-history.md) | Implementado | Administrador, Supervisor, Operador IES, Estudiante |
| [Métricas e inglés](academic-tracking/metrics-english.md)                         | Implementado | Operador IES                                        |
| [Cálculo de estado y advertencias](academic-tracking/grade-calculation.md)        | Implementado | Sistema                                             |
| [Cierre y devolución](academic-tracking/closure-workflow.md)                      | Implementado | Operador IES, Administrador                         |

## Modelos de calificación y promoción

| Funcionalidad                                                                            | Estado                    | Actores                                             |
| ---------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------- |
| [Catálogo de modelos de calificación](grading-promotion/grading-model-catalog.md)        | Implementado              | Administrador, Operador IES, autenticados           |
| [Versionado y publicación de modelos](grading-promotion/grading-model-versioning.md)     | Implementado              | Administrador                                       |
| [Asignación de modelos a IES y programas](grading-promotion/grading-model-assignment.md) | Parcialmente implementado | Administrador, Operador IES                         |
| [Evaluación y ajuste de promoción](grading-promotion/promotion-evaluation.md)            | Implementado              | Administrador, Operador IES, Supervisor, Sistema    |
| [Excepciones de promoción](grading-promotion/promotion-exceptions.md)                    | Implementado              | Administrador, Operador IES, Supervisor             |
| [Ejecución e historial de promociones](grading-promotion/promotion-execution.md)         | Implementado              | Administrador, Operador IES, Supervisor, Estudiante |
| [Plan de mejora](grading-promotion/improvement-plan.md)                                  | Implementado              | Administrador, Supervisor, Operador IES, Estudiante |

## Autorreportes y bienestar

| Funcionalidad                                                                          | Estado                    | Actores                                  |
| -------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------- |
| [Banco y versiones del formulario](student-support/self-report-forms.md)               | Parcialmente implementado | ADMIN                                    |
| [Disponibilidad y envío del autorreporte](student-support/self-report-submission.md)   | Parcialmente implementado | STUDENT                                  |
| [Consulta de autorreportes](student-support/self-report-queries.md)                    | Implementado              | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT |
| [Exportación de autorreportes](student-support/self-report-export.md)                  | Implementado              | ADMIN, SUPERVISOR, IES_OPERATOR          |
| [Frecuencia de bienestar](student-support/wellbeing-frequency.md)                      | Implementado              | ADMIN, IES_OPERATOR                      |
| [Indicadores de bienestar y proyecto de vida](student-support/wellbeing-indicators.md) | Implementado              | ADMIN, IES_OPERATOR                      |

## Condonación y evidencias

| Funcionalidad                                                                            | Estado                                                                                     | Actores                                                             |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| [Catálogo de actividades de condonación](condonation/activity-catalog.md)                | Implementado                                                                               | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT                            |
| [Propuesta y consulta de planes de condonación](condonation/plan-proposal.md)            | Implementado                                                                               | IES_OPERATOR, STUDENT, ADMIN, SUPERVISOR                            |
| [Envío y revisión de planes](condonation/plan-review.md)                                 | Implementado                                                                               | IES_OPERATOR, ADMIN, SUPERVISOR                                     |
| [Ejecución, informe y evaluación del plan](condonation/plan-execution-and-evaluation.md) | Parcialmente implementado (se registran ejecuciones pero no se pueden consultar, F-CON-07) | IES_OPERATOR, STUDENT, ADMIN, SUPERVISOR                            |
| [Cierre de condonación](condonation/plan-closure.md)                                     | Parcialmente implementado (bloqueos sin salida, F-CON-03)                                  | ADMIN (emite); ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT (consultan) |
| [Subida de evidencias](condonation/evidence-upload.md)                                   | Implementado (con filtros de contenido eludibles, F-CON-01 y F-CON-02)                     | ADMIN, IES_OPERATOR, STUDENT                                        |
| [Consulta y descarga de evidencias](condonation/evidence-access.md)                      | Implementado                                                                               | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT                            |
| [Revisión de evidencias](condonation/evidence-review.md)                                 | Implementado                                                                               | ADMIN, SUPERVISOR                                                   |
| [Almacenamiento privado de archivos](condonation/file-storage.md)                        | Implementado                                                                               | Sistema                                                             |

## Riesgo, alertas, tableros y reportes

| Funcionalidad                                                                   | Estado       | Actores                                  |
| ------------------------------------------------------------------------------- | ------------ | ---------------------------------------- |
| [Motor de cálculo de riesgo](monitoring/risk-engine.md)                         | Implementado | Sistema                                  |
| [Consulta, explicación y recálculo de riesgo](monitoring/risk-assessments.md)   | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT |
| [Políticas de riesgo](monitoring/risk-policies.md)                              | Implementado | ADMIN, operador de BD (CLI)              |
| [Alertas y su ciclo de vida](monitoring/alerts.md)                              | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, Sistema |
| [Barrido de registros faltantes](monitoring/missing-record-alerts.md)           | Implementado | Sistema                                  |
| [Acciones sobre alertas](monitoring/alert-actions.md)                           | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR          |
| [Notificaciones por correo y eventos](monitoring/notifications.md)              | Implementado | Sistema                                  |
| [Semáforo de estudiantes](monitoring/student-risk-board.md)                     | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR          |
| [Analítica del tablero](monitoring/dashboard-analytics.md)                      | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT |
| [Solicitud y descarga de informes](monitoring/report-exports.md)                | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR          |
| [Generación en segundo plano de informes XLSX](monitoring/report-generation.md) | Implementado | Sistema                                  |
