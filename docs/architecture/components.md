# Componentes (C4 nivel 3)

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Las reglas de cada funcionalidad están en [reglas de negocio](../business/business-rules.md) y sus requisitos en `specs/features/`.

## Infraestructura compartida

| Componente                      | Responsabilidad                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| `PrismaModule` (global)         | `DatabasePool`, `PrismaService`, `TenantPrismaService`, transacciones y `AuditLogger` |
| `CommonModule`                  | Enlaza `EventPublisher` y `EventSubscriber` al mismo bus en proceso                   |
| `RateLimitModule`               | `ClientThrottlerGuard` global                                                         |
| `AuthModule.forRoot()` (global) | Autenticación, autorización, `ScopeService`, instancia de better-auth                 |
| `AuditModule` (global)          | `AuditService` como `AuditLogWriter` y consulta de la bitácora                        |
| `MailModule` (global)           | `MailService` sobre SMTP                                                              |

## Módulos por dominio

| Dominio        | Módulo                                                          | Responsabilidad                                 | Exporta                                            | Persistencia principal              |
| -------------- | --------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------- | ----------------------------------- |
| Identidad      | `auth`                                                          | Sesiones, JWT, usuario autenticado, alcance     | `ScopeService`, `AccessPolicy`, better-auth        | `public`                            |
| Identidad      | `users`                                                         | Usuarios y roles                                | `AccountInvitation`                                | `public` (adaptador de better-auth) |
| Identidad      | `password-recovery`                                             | Recuperación de contraseña                      | —                                                  | vía better-auth                     |
| Identidad      | `audit`                                                         | Bitácora                                        | `AuditService`, `AuditLogWriter`                   | `public`                            |
| Identidad      | `mail`                                                          | Correo                                          | `MailService`                                      | —                                   |
| Instituciones  | `ies`                                                           | IES, activación                                 | `IesService`                                       | `public`                            |
| Instituciones  | `programs`                                                      | Programas e indicadores                         | `ProgramsService`                                  | `public`                            |
| Instituciones  | `academic-periods`                                              | Periodos, ciclo de vida, configuración por IES  | `AcademicPeriodsService`, `PeriodIesService`       | `public`                            |
| Beneficiarios  | `beneficiaries`                                                 | Registro, importación, cuentas                  | `BeneficiariesService`, `BeneficiaryImportService` | IES e índice en `public`            |
| Seguimiento    | `academic-tracking`                                             | Fichas, cortes, cálculo, cierre                 | servicios de fichas, `GradeCalculator`             | IES                                 |
| Calificación   | `grading-models` (global)                                       | Modelos, versiones, asignaciones                | `GradingModelsService`, disponibilidad             | `public`                            |
| Calificación   | `promotions`                                                    | Evaluación, excepciones, ejecución, mejora      | servicios de promoción                             | IES                                 |
| Acompañamiento | `self-reports`                                                  | Preguntas, formularios, respuestas, exportación | `SelfReportCompletionService`                      | `public` e IES                      |
| Acompañamiento | `wellbeing`                                                     | Indicadores de bienestar                        | —                                                  | IES                                 |
| Condonación    | `condonation-plans`                                             | Catálogo, planes, revisión, ejecución, cierre   | —                                                  | IES y catálogo en `public`          |
| Condonación    | `evidences`                                                     | Carga, revisión y descarga de evidencias        | —                                                  | IES y disco                         |
| Condonación    | `storage`                                                       | Archivos privados                               | `FileStorage`, `IesFolders`                        | disco                               |
| Monitoreo      | `risk` (`RiskModule`, `RiskPolicyModule`, `RiskOverviewModule`) | Motor, políticas, tablero, trabajador           | `RiskEngine`, `RiskEvaluator`                      | `public` e IES                      |
| Monitoreo      | `alert-actions`                                                 | Acciones sobre alertas                          | —                                                  | IES                                 |
| Monitoreo      | `notifications` (`NotificationsModule`, `AlertSweepModule`)     | Correos de plazos, detección y avisos; sin HTTP | —                                                  | `public` e IES                      |
| Monitoreo      | `dashboard`                                                     | Indicadores agregados                           | —                                                  | vistas `public.v_*`                 |
| Monitoreo      | `reports`                                                       | Exportaciones en segundo plano                  | —                                                  | `public.report_exports` y vistas    |
| Plataforma     | `health`                                                        | Liveness                                        | —                                                  | —                                   |

## Persistencia real

Todos los módulos enlazan implementaciones sobre base de datos; ningún `*.module.ts` usa un DAO en memoria. `InMemoryUsersDao` existe solo para pruebas. `SessionDao`, `UserDao`, `ClosureDao` e `ImprovementDao` son clases concretas sin abstracción, a diferencia del resto.

## Diagrama

Diagrama: [módulos y capas](../diagrams/tecnico/arquitectura.md#módulos).
