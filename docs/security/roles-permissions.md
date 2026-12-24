# Roles y permisos

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Fuente: [`common/enums/index.ts`](../../app/src/common/enums/index.ts#L13) y [`access.policy.ts`](../../app/src/common/guards/access.policy.ts). El rol se lee de la tabla `user` en cada petición; no viaja en el JWT.

## Roles y alcance

| Rol            | Quién                    | Alcance                          | Condición para autenticarse                                    |
| -------------- | ------------------------ | -------------------------------- | -------------------------------------------------------------- |
| `ADMIN`        | Secretaría               | `GLOBAL`                         | cuenta `ACTIVE`                                                |
| `SUPERVISOR`   | Secretaría (seguimiento) | `GLOBAL`                         | cuenta `ACTIVE`                                                |
| `IES_OPERATOR` | Personal de una IES      | `IES` (`iesId`)                  | `ACTIVE` y con `iesId`; si no, 401 `misconfigured_account`     |
| `STUDENT`      | Becario                  | `STUDENT` (`studentId`, `iesId`) | `ACTIVE` y con `studentId`; si no, 401 `misconfigured_account` |

## Matriz rol × permiso (exacta)

| Permiso                                                       | ADMIN | SUPERVISOR | IES_OPERATOR | STUDENT | Nº rutas que lo aceptan |
| ------------------------------------------------------------- | :---: | :--------: | :----------: | :-----: | :---------------------: |
| `ies:configure` (`IES_CONFIGURE`)                             |  Sí   |     -      |      -       |    -    |           12            |
| `grading-model:configure` (`GRADING_MODEL_CONFIGURE`)         |  Sí   |     -      |      Sí      |    -    |            6            |
| `students:view` (`STUDENTS_VIEW`)                             |  Sí   |     Sí     |      Sí      |    -    |            8            |
| `students:manage` (`STUDENTS_MANAGE`)                         |  Sí   |     -      |      Sí      |    -    |            9            |
| `benefit:reverse` (`BENEFIT_REVERSE`)                         |  Sí   |     Sí     |      -       |    -    |            1            |
| `tracking-record:create` (`TRACKING_RECORD_CREATE`)           |   -   |     -      |      Sí      |    -    |            9            |
| `tracking-record:review` (`TRACKING_RECORD_REVIEW`)           |  Sí   |     -      |      -       |    -    |            6            |
| `period-closure:request` (`PERIOD_CLOSURE_REQUEST`)           |   -   |     -      |      Sí      |    -    |            1            |
| `period-closure:approve` (`PERIOD_CLOSURE_APPROVE`)           |  Sí   |     -      |      -       |    -    |            3            |
| `period:reopen` (`PERIOD_REOPEN`)                             |  Sí   |     -      |      -       |    -    |            1            |
| `promotion:run` (`PROMOTION_RUN`)                             |  Sí   |     -      |      Sí      |    -    |           10            |
| `promotion:approve-exception` (`PROMOTION_APPROVE_EXCEPTION`) |  Sí   |     -      |      -       |    -    |            8            |
| `self-report:fill` (`SELF_REPORT_FILL`)                       |   -   |     -      |      -       |   Sí    |            2            |
| `self-report:configure` (`SELF_REPORT_CONFIGURE`)             |  Sí   |     -      |      -       |    -    |            5            |
| `plan:edit` (`PLAN_EDIT`)                                     |   -   |     -      |      Sí      |    -    |            8            |
| `plan:activities:record` (`PLAN_ACTIVITIES_RECORD`)           |   -   |     -      |      Sí      |   Sí    |            6            |
| `plan:approve` (`PLAN_APPROVE`)                               |  Sí   |     Sí     |      -       |    -    |           11            |
| `evidence:upload` (`EVIDENCE_UPLOAD`)                         |  Sí   |     -      |      Sí      |   Sí    |            4            |
| `reports:view` (`REPORTS_VIEW`)                               |  Sí   |     Sí     |      Sí      |   Sí    |           16            |
| `export` (`EXPORT`)                                           |  Sí   |     Sí     |      Sí      |    -    |            5            |
| `audit-log:view` (`AUDIT_LOG_VIEW`)                           |  Sí   |     -      |      -       |    -    |            1            |
| `users:manage` (`USERS_MANAGE`)                               |  Sí   |     -      |      -       |    -    |            5            |
| `wellbeing:view` (`WELLBEING_VIEW`)                           |  Sí   |     -      |      Sí      |    -    |            4            |
| `wellbeing:record` (`WELLBEING_RECORD`)                       |   -   |     -      |      Sí      |    -    |            2            |
| **Total de permisos**                                         |  18   |     5      |      13      |    4    |                         |

«Nº rutas» cuenta las operaciones cuyo decorador nombra el permiso; una ruta con varios permisos cuenta en cada uno. Además hay 16 rutas para cualquier autenticado y 6 públicas.

## Restricciones por encima de la matriz

El permiso no basta en estas operaciones:

| Operación                                             | Restricción                                                                                                                                       | Código                                                                                                            |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Crear y editar el catálogo de modelos de calificación | solo `ADMIN` (403), aunque el operador tenga `grading-model:configure`                                                                            | [`grading-models.service.ts`](../../app/src/modules/grading-models/services/grading-models.service.ts)            |
| Asignar un modelo a una IES                           | `ADMIN`, u operador de esa IES si `delegatesGradingModel`                                                                                         | [`access.policy.ts`](../../app/src/common/guards/access.policy.ts#L58)                                            |
| Certificar el cierre de condonación                   | solo `ADMIN` (`SUPERVISOR` tiene `plan:approve` y recibe 403)                                                                                     | [`closure.service.ts`](../../app/src/modules/condonation-plans/services/closure.service.ts)                       |
| Corregir un plan `REJECTED`                           | solo `IES_OPERATOR`                                                                                                                               | [`condonation-plans.service.ts`](../../app/src/modules/condonation-plans/services/condonation-plans.service.ts)   |
| Corregir programa o semestre de un becario            | solo `ADMIN`                                                                                                                                      | [`beneficiary-update.service.ts`](../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L51) |
| Cambiar estado de un becario                          | `SUPERVISOR` solo `WITHDRAWN` (`BENEFIT_LOSS`) a `SUSPENDED`; esa reversa solo `ADMIN` o `SUPERVISOR`; la pérdida y el egreso manual solo `ADMIN` | [`assertStatusTransition`](../../app/src/modules/beneficiaries/beneficiaries.service.ts)                          |
| Ver respuestas de autorreportes                       | `ADMIN` y el propio estudiante; puntajes y exportación detallada solo `ADMIN`                                                                     | [`answer-visibility.ts`](../../app/src/modules/self-reports/rules/answer-visibility.ts)                           |
| Ver `appliedRules` en evaluaciones de riesgo          | solo `ADMIN` (pero ver F-MON-002)                                                                                                                 | [`risk.mapper.ts`](../../app/src/modules/risk/mapper/risk.mapper.ts)                                              |
| Gestionar usuarios                                    | no sobre sí mismo (rol, desactivación), no quitar el último `ADMIN` activo, no cuentas `STUDENT`                                                  | [`user-rules.ts`](../../app/src/modules/users/rules/user-rules.ts)                                                |

## Observaciones de diseño

- El primer `ADMIN` se crea con un comando en el servidor, solo mientras no haya otro activo ([despliegue](../infrastructure/deployment.md#primer-administrador)).
- Un mismo `ADMIN` puede pedir y aprobar una excepción de promoción (F-GRP-008) y subir, aceptar y certificar una evidencia (F-CON-12).
- `SUPERVISOR` no tiene `wellbeing:view`, pero recibe indicadores de bienestar por las explicaciones de riesgo (F-MON-002).
- `STUDENT` tiene `reports:view`, lo que abre sus fichas completas, incluidas notas del personal (F-TRK-011).
