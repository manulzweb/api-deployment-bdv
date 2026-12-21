# Disponibilidad y envío del autorreporte

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

## Identificación

- **Casos de uso:** [UC-103](../../use-cases/student-support/UC-103-check-self-report-availability.md), [UC-104](../../use-cases/student-support/UC-104-submit-self-report.md)
- **Dominio:** student-support (self-reports)
- **Estado:** Parcialmente implementado. El flujo está completo, pero depende de puntajes que ninguna API carga (F-STS-001); elegibilidad y periodos admitidos son provisionales en el propio código.

## Objetivo

El estudiante consulta si puede responder y envía un autorreporte por ventana; el servidor calcula la tendencia.

## Actores

STUDENT (`self-report:fill`). Indirectos: motor de riesgo.

## Precondiciones

Cuenta STUDENT vinculada a becario e IES; periodo `OPEN` con una única ventana abierta con nombre (marzo, junio, septiembre o diciembre); versión activa con puntuación completa; becario `ACTIVE`.

## Disparador

El estudiante abre la pantalla de autorreporte.

## Ruta feliz (envío)

1. `POST /api/v1/self-reports` con `formId` y `answers`.
2. Autenticación, permiso, CSRF, límite de tasa.
3. Zod `submitSelfReportSchema` (estricto: rechaza identidad, ventana, fecha, puntaje o tendencia).
4. Identidad desde la sesión: `studentOf` ([context](../../../app/src/modules/self-reports/services/self-report-context.service.ts#L41)).
5. Se leen todos los periodos `OPEN` (páginas de 100) y se elige la ventana abierta ([window](../../../app/src/modules/self-reports/rules/self-report-window.ts#L30)).
6. Versión respondible y `formId` igual a la vigente.
7. Validación de respuestas ([answers](../../../app/src/modules/self-reports/rules/self-report-answers.ts#L23)).
8. Becario leído mediante `BeneficiariesService` (solo `id`, `iesId`, `status`), estado elegible y sin envío previo en la ventana.
9. Tendencia: promedio de puntajes de respuestas puntuadas, clasificado por bandas; `null` si ninguna cuenta.
10. Transacción en el esquema de la IES: inserta `self_reports` y `self_report_answers`, audita (sin respuestas ni tendencia) y recalcula riesgo ([service](../../../app/src/modules/self-reports/services/self-reports.service.ts#L136)).
11. Tras el commit publica `self-report.submitted` en memoria (hoy sin suscriptores).
12. `201` con `Location`, el reporte, la tendencia y las respuestas.

## Flujos alternativos

Disponibilidad (`GET`) responde siempre `200` con `status`, en este orden ([service](../../../app/src/modules/self-reports/services/self-reports.service.ts#L56)):

1. `NO_OPEN_WINDOW` (sin consultar al becario).
2. `ALREADY_SUBMITTED` con `submission` (aunque el estado del becario haya cambiado).
3. `NOT_ELIGIBLE`.
4. `FORM_NOT_READY`.
5. `AVAILABLE` con el formulario sin puntajes.

## Flujos de excepción

| HTTP | Mensaje                                                                                                                                                                                                        | Condición                                             | Origen                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 400  | lista Zod                                                                                                                                                                                                      | cuerpo inválido                                       | [schema](../../../app/src/modules/self-reports/schemas/submit-self-report.schema.ts#L21)      |
| 400  | lista (`... is not in this form`, `is answered twice`, `applies only after its condition is met`, `takes a text, not an option`, `takes one of its options, not a text`, `is not an option of`, `is required`) | respuestas no encajan                                 | [answers](../../../app/src/modules/self-reports/rules/self-report-answers.ts#L52)             |
| 403  | `Only students answer self-reports.`                                                                                                                                                                           | alcance no STUDENT                                    | [context](../../../app/src/modules/self-reports/services/self-report-context.service.ts#L43)  |
| 404  | `The student record does not exist.`                                                                                                                                                                           | becario inexistente u otro registro                   | [context](../../../app/src/modules/self-reports/services/self-report-context.service.ts#L116) |
| 409  | `The student account is not linked to an institution.`                                                                                                                                                         | cuenta sin IES                                        | [identity](../../../app/src/modules/self-reports/rules/student-identity.ts#L18)               |
| 409  | `No self-report window is open now.`                                                                                                                                                                           | fuera de ventana (POST)                               | [context](../../../app/src/modules/self-reports/services/self-report-context.service.ts#L77)  |
| 409  | `More than one self-report window is open; the calendar must be corrected.`                                                                                                                                    | solapamiento (GET y POST)                             | [window](../../../app/src/modules/self-reports/rules/self-report-window.ts#L43)               |
| 409  | `The open self-report window needs a name of up to 50 characters.`                                                                                                                                             | ventana sin nombre                                    | [window](../../../app/src/modules/self-reports/rules/self-report-window.ts#L50)               |
| 409  | `The self-report form is not ready: it needs an approved scoring.`                                                                                                                                             | sin versión respondible                               | [context](../../../app/src/modules/self-reports/services/self-report-context.service.ts#L98)  |
| 409  | `The self-report form changed. Load the current form and answer it again.`                                                                                                                                     | `formId` antiguo                                      | [form-selection](../../../app/src/modules/self-reports/rules/form-selection.ts#L13)           |
| 409  | `The beneficiary status does not allow submitting self-reports.`                                                                                                                                               | estado no `ACTIVE`                                    | [service](../../../app/src/modules/self-reports/services/self-reports.service.ts#L123)        |
| 409  | `The self-report of this window was already submitted.`                                                                                                                                                        | duplicado o carrera                                   | [service](../../../app/src/modules/self-reports/services/self-reports.service.ts#L198)        |
| 500  | `Internal server error` / formulario ilegible                                                                                                                                                                  | fallo de base de datos o de riesgo (todo se revierte) | [e2e](../../../app/test/self-reports.e2e-spec.ts#L602)                                        |

## Postcondiciones

Un autorreporte inmutable por becario, periodo y ventana, con una fila por respuesta; auditoría y riesgo actualizados.

## Contrato de API

Headers: `Authorization: Bearer <token>`; en `POST`, `X-CSRF-Token`, cookies CSRF y `Content-Type: application/json`. Sin path ni query params.

### GET /api/v1/self-report-availability

Respuesta: `status`, `window {periodId,windowName,startDate,endDate}|null`, `form {id,version,questions[{id,code,text,responseType,required,conditionOptionId,options[{id,label,value}]}]}|null`, `submission {id,trend|null,submittedAt}|null`. Códigos 200, 401, 403, 404, 409, 500.

```json
{ "status": "NO_OPEN_WINDOW", "window": null, "form": null, "submission": null }
```

### POST /api/v1/self-reports

| Campo                  | Tipo            | Restricción                             |
| ---------------------- | --------------- | --------------------------------------- |
| `formId`               | string          | 1 a 100, sin espacios laterales         |
| `answers`              | array           | 1 a 100                                 |
| `answers[].questionId` | string          | 1 a 100                                 |
| `answers[].optionId`   | string opcional | preguntas cerradas                      |
| `answers[].text`       | string opcional | recortado, 1 a 1000; preguntas abiertas |

```json
{
  "formId": "<uuid>",
  "answers": [
    { "questionId": "srq-01", "optionId": "srq-01-always" },
    { "questionId": "srq-17", "optionId": "srq-17-yes" },
    { "questionId": "srq-18", "text": "Texto ficticio" }
  ]
}
```

```json
{
  "id": "<uuid>",
  "iesId": "<ies>",
  "beneficiaryId": "<becario>",
  "periodId": "<periodo>",
  "windowName": "Marzo",
  "formId": "<uuid>",
  "trend": "POSITIVE",
  "submittedAt": "2027-03-10T15:00:00.000Z",
  "answers": [
    { "questionId": "srq-01", "optionId": "srq-01-always", "answerText": null }
  ]
}
```

Códigos 201, 400, 401, 403, 404, 409, 429, 500.

## Reglas de negocio

| ID         | Regla                                                                                                                         | Código                                                                                                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-STS-006 | Identidad, IES, ventana, fecha y tendencia las fija el servidor                                                               | [service](../../../app/src/modules/self-reports/services/self-reports.service.ts#L95)                                                                                            |
| BR-STS-007 | Solo periodos `OPEN`; ventana inclusiva, en un mes 03/06/09/12 de Colombia                                                    | [context](../../../app/src/modules/self-reports/services/self-report-context.service.ts#L52), [calendar](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L12) |
| BR-STS-008 | Exactamente una ventana abierta y con nombre de hasta 50                                                                      | [window](../../../app/src/modules/self-reports/rules/self-report-window.ts#L42)                                                                                                  |
| BR-STS-009 | Solo becarios `ACTIVE` (provisional)                                                                                          | [eligibility](../../../app/src/modules/self-reports/rules/self-report-eligibility.ts#L7)                                                                                         |
| BR-STS-010 | Un envío por becario, periodo y ventana                                                                                       | [DAO](../../../app/src/modules/self-reports/dao/prisma-self-report.dao.ts#L104), índice único                                                                                    |
| BR-STS-011 | Obligatorias visibles respondidas; condicional solo si se eligió su opción                                                    | [answers](../../../app/src/modules/self-reports/rules/self-report-answers.ts#L45)                                                                                                |
| BR-STS-012 | Tendencia = promedio sin redondeo de respuestas puntuadas; banda con mayor mínimo alcanzado; `null` sin respuestas puntuables | [trend](../../../app/src/modules/self-reports/rules/trend-scoring.ts#L31)                                                                                                        |
| BR-STS-013 | La auditoría guarda el número de respuestas, no su contenido ni la tendencia                                                  | [service](../../../app/src/modules/self-reports/services/self-reports.service.ts#L150)                                                                                           |

## Componentes involucrados

[SelfReportsController](../../../app/src/modules/self-reports/self-reports.controller.ts#L52), [AvailabilityController](../../../app/src/modules/self-reports/self-report-availability.controller.ts), [SelfReportsService](../../../app/src/modules/self-reports/services/self-reports.service.ts), [ContextService](../../../app/src/modules/self-reports/services/self-report-context.service.ts), [BeneficiariesServiceLookup](../../../app/src/modules/self-reports/beneficiary-lookup.ts#L25), `AcademicPeriodsService`, [PrismaSelfReportDao](../../../app/src/modules/self-reports/dao/prisma-self-report.dao.ts), `RiskEngine` vía `StudentRiskRefresher` ([module](../../../app/src/modules/self-reports/self-reports.module.ts#L68)).

## Seguridad

Capas comunes a todos los endpoints: prefijo `/api/v1` ([app.setup.ts](../../../app/src/app.setup.ts#L47)); autorización deny-by-default y `@RequirePermission` ([require-permission.decorator.ts](../../../app/src/common/decorators/require-permission.decorator.ts)); permisos por rol ([enums](../../../app/src/common/enums/index.ts)); límite de 100 peticiones por segundo por cuenta (o IP sin usuario) ([throttle.ts](../../../app/src/config/throttle.ts), [client-throttler.guard.ts](../../../app/src/common/guards/client-throttler.guard.ts)); las escrituras exigen además `X-CSRF-Token` ([csrf.ts](../../../app/src/config/csrf.ts), exenciones en [app.setup.ts](../../../app/src/app.setup.ts#L74)). Formatos de error: ver [índice de API](../../api/student-support.md#errores-comunes). Alcance: el propio becario en su IES (falla cerrado si la consulta devuelve otro registro, sin registrar ids). Datos sensibles: las respuestas abiertas (salud emocional) se guardan en texto plano; no viajan en auditoría, evento ni mensajes de error. Abuso: único índice contra duplicados; sin límite específico. Auditoría: solo el envío (sin IP).

## Persistencia

Esquema de la IES: `self_reports` (único `beneficiary_id, period_id, window_name`; FK a periodo, formulario y becario), `self_report_answers` (único `self_report_id, question_id`; CHECK opción o texto; FK compuesta a opción), [migración](../../../app/prisma/tenant/migrations/20261216100000_self_report_answers/migration.sql). `public.audit_logs`. Todo en una transacción junto con el riesgo. El cierre del periodo por IES no se comprueba (F-STS-003).

## Diagramas

```mermaid
flowchart LR
  S["STUDENT"] --> U1(("UC-103 Consultar disponibilidad"))
  S --> U2(("UC-104 Enviar autorreporte"))
  U2 --> R["Motor de riesgo"]
```

```mermaid
sequenceDiagram
  actor E as STUDENT
  participant C as Controller
  participant S as SelfReportsService
  participant P as Periodos
  participant DB as Esquema IES
  E->>C: POST /self-reports
  C->>S: submit(user, dto)
  S->>P: periodos OPEN
  S->>DB: versión, becario, envío previo
  S->>DB: BEGIN, insertar, auditar, riesgo, COMMIT
  S->>S: publicar evento
  C-->>E: 201
```

```mermaid
flowchart TD
  A["POST"] --> B{"Ventana única abierta"}
  B -- no --> X["409"]
  B -- sí --> C{"Versión respondible y vigente"}
  C -- no --> X
  C -- sí --> D{"Respuestas válidas"}
  D -- no --> Y["400"]
  D -- sí --> E{"Elegible y sin envío"}
  E -- no --> X
  E -- sí --> F["Transacción y 201"]
```

```mermaid
stateDiagram-v2
  [*] --> Disponible
  Disponible --> Enviado: POST valido
  Enviado --> [*]
```

## Pruebas

- Existentes: [self-reports.service.spec](../../../app/src/modules/self-reports/services/self-reports.service.spec.ts), reglas ([window](../../../app/src/modules/self-reports/rules/self-report-window.spec.ts), [answers](../../../app/src/modules/self-reports/rules/self-report-answers.spec.ts), [trend](../../../app/src/modules/self-reports/rules/trend-scoring.spec.ts), [eligibility](../../../app/src/modules/self-reports/rules/self-report-eligibility.spec.ts), [identity](../../../app/src/modules/self-reports/rules/student-identity.spec.ts)), [schema](../../../app/src/modules/self-reports/schemas/submit-self-report.schema.spec.ts), [lookup](../../../app/src/modules/self-reports/beneficiary-lookup.spec.ts), [mapper](../../../app/src/modules/self-reports/mapper/self-report.mapper.spec.ts), [e2e](../../../app/test/self-reports.e2e-spec.ts#L388), [integración](../../../app/test/self-reports.integration-spec.ts#L643) (concurrencia, rollback, restricciones, alerta `ON_ALERT`).
- No cubiertos: envío con periodo cerrado para la IES; fallo del motor de riesgo; rechazo CSRF.
- Recomendados: los tres anteriores.

## Trazabilidad

| Comportamiento          | Archivo                                                                                      | Clase o función        | Evidencia                   |
| ----------------------- | -------------------------------------------------------------------------------------------- | ---------------------- | --------------------------- |
| Disponibilidad          | [service](../../../app/src/modules/self-reports/services/self-reports.service.ts#L56)        | `availability`         | orden de estados            |
| Envío                   | [service](../../../app/src/modules/self-reports/services/self-reports.service.ts#L82)        | `submit`               | validación y transacción    |
| Duplicado               | [DAO](../../../app/src/modules/self-reports/dao/prisma-self-report.dao.ts#L256)              | `isWindowKeyViolation` | solo el índice de ventana   |
| Formulario sin puntajes | [context](../../../app/src/modules/self-reports/services/self-report-context.service.ts#L87) | `answerableForm`       | nunca tendencia por defecto |
