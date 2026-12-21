# Entidades

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

Columnas en el [diccionario](data-dictionary.md). "Usa" indica los principales módulos (bajo `app/src/modules/`) que acceden a la tabla. Los `*.module.ts` enlazan DAO de Prisma y, en `users`, el adaptador de better-auth; los DAO en memoria aparecen en pruebas.

## `public`

| Tabla                                                                | Propósito y ciclo de vida                                                                           | Usa                                            |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `user`                                                               | Cuenta, rol y alcance. ACTIVE/INACTIVE                                                              | `auth`, `users`, `beneficiaries`               |
| `session`                                                            | Sesiones; se borran al revocar; cascada al borrar usuario                                           | `auth`, `users`, `beneficiaries`               |
| `account`                                                            | Credencial por usuario                                                                              | `auth`, `beneficiaries`                        |
| `verification`                                                       | Tokens de reset/invitación                                                                          | `auth`, `beneficiaries`                        |
| `jwks`                                                               | Claves de firma                                                                                     | `auth` (solo better-auth)                      |
| `audit_logs`                                                         | Bitácora inmutable                                                                                  | `audit`, `database/prisma-audit-logger.ts`     |
| `ies`                                                                | Inquilino. DRAFT/ACTIVE/INACTIVE                                                                    | `ies` y casi todos (alcance y esquema)         |
| `programs`                                                           | Programas; se desactivan con `active`                                                               | `programs`, `beneficiaries`                    |
| `academic_periods`                                                   | SCHEDULED, OPEN, CLOSED (con reapertura)                                                            | `academic-periods`                             |
| `period_ies_configs`                                                 | Prórroga, solicitud y cierre por IES                                                                | `academic-periods`                             |
| `grading_models`                                                     | Cabecera                                                                                            | `grading-models`                               |
| `grading_model_versions`                                             | DRAFT, PUBLISHED, ARCHIVED                                                                          | `grading-models`                               |
| `single_grade_configs`, `cutoff_configs`, `grading_model_components` | Contenido de la versión; cascada al borrar un borrador                                              | `grading-models`                               |
| `ies_grading_models`                                                 | Qué versión usa cada IES/programa y desde cuándo                                                    | `grading-models`, `academic-tracking`          |
| `promotion_rules`                                                    | Reglas de promoción por versión o globales                                                          | `grading-models`, `promotions`                 |
| `risk_rules`                                                         | Reglas del semáforo                                                                                 | `grading-models`, `risk`                       |
| `risk_policies`                                                      | Parámetros globales y por IES                                                                       | `risk`                                         |
| `risk_jobs`                                                          | Cola: se inserta o renueva, se toma con `SKIP LOCKED`, se borra al terminar, se aparca al 5.º fallo | `risk`                                         |
| `self_report_forms`                                                  | Versiones publicadas del cuestionario                                                               | `self-reports`                                 |
| `self_report_questions`, `self_report_options`                       | Banco cargado por migración; la API lo lee                                                          | `self-reports`                                 |
| `activity_catalog`                                                   | Catálogo; las actividades retiradas se desactivan                                                   | `condonation-plans`                            |
| `beneficiary_index`                                                  | Directorio global, lo escribe el trigger                                                            | `beneficiaries`, `database`, `reports`, `risk` |
| `report_exports`                                                     | PENDING, RUNNING, READY, FAILED, EXPIRED                                                            | `reports`                                      |

## Cada esquema `ies_*`

| Tabla                                                         | Propósito y ciclo de vida                                                                              | Usa                                                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `beneficiaries`                                               | Becario; cambia de estado                                                                              | `beneficiaries` y consumidores                                                                 |
| `beneficiary_status_history`                                  | Un registro por cambio de estado                                                                       | `beneficiaries`, `condonation-plans`                                                           |
| `tracking_records`                                            | OPEN, CLOSURE_REQUESTED, CORRECTION_PENDING, CLOSED; una por beneficiario y periodo                    | `academic-tracking`, `grading-models` (reasignación)                                           |
| `cutoff_grades`                                               | DRAFT, SUBMITTED                                                                                       | `academic-tracking`                                                                            |
| `subject_records`                                             | Materias de la ficha                                                                                   | La semilla las crea; `grading-models` las lee al reasignar; no se halló un DAO que las escriba |
| `english_records`                                             | Inglés (1:1)                                                                                           | `academic-tracking`, `risk`, `promotions`                                                      |
| `wellbeing_indicators`, `wellbeing_frequencies`               | Indicadores por ciclo y su periodicidad                                                                | `wellbeing`                                                                                    |
| `interviews`                                                  | Entrevistas                                                                                            | Lectura en `risk` y `evidences`; no se halló un DAO que las cree                               |
| `self_reports`, `self_report_answers`                         | Un envío por ventana                                                                                   | `self-reports`                                                                                 |
| `self_report_reminders`                                       | Marca de recordatorio enviado                                                                          | `notifications`                                                                                |
| `condonation_plans`                                           | DRAFT, IN_REVIEW, APPROVED, REJECTED, IN_PROGRESS, REPORT_SUBMITTED, COMPLETED, PARTIAL, NOT_COMPLETED | `condonation-plans`                                                                            |
| `condonation_plan_versions`                                   | Instantánea por envío                                                                                  | `condonation-plans`                                                                            |
| `plan_activities`, `activity_executions`                      | Compromiso y ejecución                                                                                 | `condonation-plans`                                                                            |
| `evidences`                                                   | PENDING, ACCEPTED, REJECTED; versiones encadenadas                                                     | `evidences`                                                                                    |
| `risk_assessments`                                            | Historial de cálculo                                                                                   | `risk`, `dashboard`, `reports`                                                                 |
| `alerts`, `alert_history`                                     | OPEN, CLOSED e historial de motivos                                                                    | `risk`, `notifications`                                                                        |
| `alert_actions`                                               | OPEN, CLOSED                                                                                           | `alert-actions`                                                                                |
| `tasks`                                                       | Planes de mejora                                                                                       | `promotions`                                                                                   |
| `promotions`, `promotion_evaluations`, `promotion_exceptions` | Evaluación, excepción (PENDING, APPROVED, REJECTED) y resultado                                        | `promotions`                                                                                   |

La columna "Usa" se obtuvo por búsqueda de accesos en el código; los flujos exactos pertenecen a los documentos de cada funcionalidad. "No se halló" no prueba ausencia.
