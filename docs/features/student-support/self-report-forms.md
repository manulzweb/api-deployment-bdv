# Banco de preguntas y versiones del formulario de autorreporte

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

## Identificación

- **Dominio:** student-support (self-reports)
- **Estado:** Implementado. Falta que el programa apruebe los puntajes y las bandas oficiales.

## Objetivo

Permitir al administrador consultar las preguntas predefinidas y habilitar un subconjunto como nueva versión inmutable del cuestionario.

## Actores

ADMIN (único rol con `self-report:configure`).

## Precondiciones

Sesión JWT vigente; banco cargado por la migración [self_report_question_bank](../../../app/prisma/migrations/20261216100000_self_report_question_bank/migration.sql) (26 preguntas, sin puntajes).

## Disparador

El administrador abre la configuración del autorreporte.

## Ruta feliz (publicar versión)

1. `POST /api/v1/self-report-forms` con `questionIds` y, si se fija la escala, `scoring`.
2. Autenticación, permiso `self-report:configure`, CSRF y límite de tasa.
3. Zod `createSelfReportFormSchema`: objeto estricto, 1 a 100 ids sin repetir.
4. Se lee el banco completo; `selectFormQuestions` rechaza ids desconocidos y preguntas condicionales sin su pregunta padre, y ordena por `displayOrder` ([form-configuration.ts](../../../app/src/modules/self-reports/rules/form-configuration.ts#L14)).
5. En una transacción de `public`: se lee la versión activa, se calcula `max(version)+1`, se desactivan las activas, se inserta la nueva con copia de texto, opciones, puntajes, `required`, `scored` y condición, y con las bandas de la versión anterior (o `null`) ([service](../../../app/src/modules/self-reports/services/self-report-forms.service.ts#L105), [DAO](../../../app/src/modules/self-reports/dao/prisma-self-report-form.dao.ts#L71)).
6. Auditoría `CREATE` / `self_report_forms` en la misma transacción (ids de preguntas, sin textos).
7. Se relee la versión y se responde `201` con `Location`.

## Flujos alternativos

- Sin versión previa: versión 1 con `trendBands: null` (no respondible).
- `GET` del banco y de las versiones: lectura paginada; `active=true` devuelve la versión vigente.
- Una versión cuyo JSON no tiene el formato actual se marca `answerable: false`, con `questions: []` ([DAO](../../../app/src/modules/self-reports/dao/prisma-self-report-form.dao.ts#L111)).

## Flujos de excepción

| HTTP      | Mensaje                                                                   | Condición                                         | Origen                                                                                            |
| --------- | ------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 400       | lista de errores Zod                                                      | cuerpo, query o id inválidos                      | [schema](../../../app/src/modules/self-reports/schemas/self-report-form.schema.ts#L61)            |
| 400       | `questionIds: "<id>" is not in the question bank.`                        | id desconocido                                    | [form-configuration.ts](../../../app/src/modules/self-reports/rules/form-configuration.ts#L20)    |
| 400       | `questionIds: "<code>" depends on "<code>", which is not enabled.`        | condicional sin padre                             | [form-configuration.ts](../../../app/src/modules/self-reports/rules/form-configuration.ts#L31)    |
| 400       | `scoring.optionScores: "<id>" is not an option of a scored question.`     | opción desconocida o que no puntúa                | [form-configuration.ts](../../../app/src/modules/self-reports/rules/form-configuration.ts)        |
| 400       | `scoring: <motivo>`                                                       | la versión quedaría sin poder calcular tendencias | [service](../../../app/src/modules/self-reports/services/self-report-forms.service.ts)            |
| 401 / 403 | guardas                                                                   | sin sesión / sin permiso                          | decorador                                                                                         |
| 404       | `Not Found`                                                               | pregunta o versión inexistente                    | [service](../../../app/src/modules/self-reports/services/self-report-forms.service.ts#L56)        |
| 409       | `Another self-report form version was saved at the same time. Try again.` | choque del número de versión (P2002)              | [service](../../../app/src/modules/self-reports/services/self-report-forms.service.ts#L97)        |
| 500       | `The stored self-report form could not be read.`                          | `trend_bands` malformadas                         | [catalog](../../../app/src/modules/self-reports/services/self-report-form-catalog.service.ts#L61) |

## Postcondiciones

Una sola versión activa (por lógica de la aplicación); las anteriores y sus autorreportes se conservan.

## Contrato de API

Headers: `Authorization: Bearer <token>`; en `POST`, además `X-CSRF-Token`, cookies CSRF y `Content-Type: application/json`.

### GET /api/v1/self-report-questions

Query: `page` (entero ≥1, defecto 1), `limit` (1 a 100, defecto 20); estricto. Códigos 200, 400, 401, 403, 429.
Respuesta: `{data: Question[], meta}`; `Question` = `id, code, text, responseType (FREQUENCY|INTENSITY|BINARY|OPEN_TEXT), required, conditionOptionId|null, scored, displayOrder, options[{id,label,value,score|null}]`.

### GET /api/v1/self-report-questions/{id}

`id`: string 1 a 100 sin espacios laterales. Devuelve una `Question`. Códigos 200, 400, 401, 403, 404.

```json
{
  "id": "srq-17",
  "code": "Q17",
  "text": "<texto>",
  "responseType": "BINARY",
  "required": true,
  "conditionOptionId": null,
  "scored": true,
  "displayOrder": 17,
  "options": [
    { "id": "srq-17-yes", "label": "Sí", "value": "YES", "score": null }
  ]
}
```

### GET /api/v1/self-report-forms

Query: `page`, `limit`, `active` (`"true"|"false"`, opcional). Orden: `version` descendente. Filas: `id, version, active, createdAt, questionCount, answerable, scoringComplete`. Códigos 200, 400, 401, 403.

### GET /api/v1/self-report-forms/{id}

Devuelve `id, version, active, createdAt, answerable, scoringComplete, trendBands[{trend,minimum}]|null, questions[]` (con `scored` y `score`, sin `displayOrder`). Códigos 200, 400, 401, 403, 404, 500.

### POST /api/v1/self-report-forms

Body estricto: `questionIds: string[]` (1 a 100, únicos) y `scoring` opcional: `optionScores[{optionId, score}]` (0 a 999,99, dos decimales; las opciones que no se envían conservan el puntaje del banco) y `trendBands[{trend, minimum}]` (de menor a mayor). Respuesta: versión completa. Códigos 201, 400, 401, 403, 409.

```json
{
  "questionIds": ["srq-17", "srq-18"],
  "scoring": {
    "optionScores": [
      { "optionId": "srq-17-yes", "score": 0 },
      { "optionId": "srq-17-no", "score": 4 }
    ],
    "trendBands": [
      { "trend": "ON_ALERT", "minimum": 0 },
      { "trend": "POSITIVE", "minimum": 2.5 }
    ]
  }
}
```

```json
{
  "id": "<uuid>",
  "version": 3,
  "active": true,
  "createdAt": "2027-01-10T15:00:00.000Z",
  "answerable": true,
  "scoringComplete": true,
  "trendBands": [
    { "trend": "ON_ALERT", "minimum": 0 },
    { "trend": "POSITIVE", "minimum": 2.5 }
  ],
  "questions": []
}
```

(`questions` abreviado en el ejemplo.)

## Reglas de negocio

| ID         | Regla                                                                                                                       | Código                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| BR-STS-001 | Una versión nunca se edita; cada cambio crea otra y pasa a ser la única activa                                              | [DAO](../../../app/src/modules/self-reports/dao/prisma-self-report-form.dao.ts#L80)            |
| BR-STS-002 | La versión guarda copia de cada pregunta, opción y puntaje                                                                  | [DAO](../../../app/src/modules/self-reports/dao/prisma-self-report-form.dao.ts#L125)           |
| BR-STS-003 | Subconjunto no vacío y sin repetidos; la condicional exige su padre                                                         | [form-configuration.ts](../../../app/src/modules/self-reports/rules/form-configuration.ts#L14) |
| BR-STS-004 | Sin `scoring`, las bandas se heredan de la versión anterior; con él, se fijan las enviadas                                  | [service](../../../app/src/modules/self-reports/services/self-report-forms.service.ts#L112)    |
| BR-STS-005 | Puntuación completa: toda opción de pregunta puntuada con puntaje, bandas únicas, ascendentes y que cubran el menor puntaje | [trend-scoring.ts](../../../app/src/modules/self-reports/rules/trend-scoring.ts#L57)           |

## Componentes involucrados

[SelfReportQuestionsController](../../../app/src/modules/self-reports/self-report-questions.controller.ts), [SelfReportFormsController](../../../app/src/modules/self-reports/self-report-forms.controller.ts), [SelfReportFormsService](../../../app/src/modules/self-reports/services/self-report-forms.service.ts), [SelfReportFormCatalog](../../../app/src/modules/self-reports/services/self-report-form-catalog.service.ts), DAO Prisma de preguntas y formularios, `AuditLogger`, `TransactionRunner`. Enlace DAO → Prisma en [self-reports.module.ts](../../../app/src/modules/self-reports/self-reports.module.ts#L60): persistencia real.

## Seguridad

Capas comunes a todos los endpoints: prefijo `/api/v1` ([app.setup.ts](../../../app/src/app.setup.ts#L47)); autorización deny-by-default y `@RequirePermission` ([require-permission.decorator.ts](../../../app/src/common/decorators/require-permission.decorator.ts)); permisos por rol ([enums](../../../app/src/common/enums/index.ts)); límite de 100 peticiones por segundo por cuenta (o IP sin usuario) ([throttle.ts](../../../app/src/config/throttle.ts), [client-throttler.guard.ts](../../../app/src/common/guards/client-throttler.guard.ts)); las escrituras exigen además `X-CSRF-Token` ([csrf.ts](../../../app/src/config/csrf.ts), exenciones en [app.setup.ts](../../../app/src/app.setup.ts#L74)). Formatos de error: ver [índice de API](../../api/student-support.md#errores-comunes). Permiso `self-report:configure` (solo ADMIN); sin alcance por IES porque el banco y las versiones son globales. Los puntajes solo salen por estas rutas y por el detalle que ve el ADMIN. Auditoría: solo la publicación. Riesgo: publicar una versión sin puntajes completos desactiva la anterior y bloquea los envíos (F-STS-002).

## Persistencia

`public.self_report_questions` (lectura); `public.self_report_options` (lectura; `score` se actualiza con `scoring`); `public.self_report_forms` (lectura, `updateMany active=false`, `create`); `public.audit_logs`. Restricción única sobre `version`, que resuelve la concurrencia; no hay índice único parcial sobre `active`.

## Pruebas

- Existentes: [forms.service.spec](../../../app/src/modules/self-reports/services/self-report-forms.service.spec.ts) (copia, bandas, auditoría, 400, 409, 404), [form-configuration.spec](../../../app/src/modules/self-reports/rules/form-configuration.spec.ts), [form.schema.spec](../../../app/src/modules/self-reports/schemas/self-report-form.schema.spec.ts), [prisma-self-report-form.dao.spec](../../../app/src/modules/self-reports/dao/prisma-self-report-form.dao.spec.ts) (Prisma simulado), [form.mapper.spec](../../../app/src/modules/self-reports/mapper/self-report-form.mapper.spec.ts), [e2e](../../../app/test/self-reports.e2e-spec.ts#L303) (DAO en memoria), [integración](../../../app/test/self-reports.integration-spec.ts#L420) (PostgreSQL real).
- No cubiertos: dos publicaciones concurrentes contra PostgreSQL; rechazo CSRF.
- Recomendados: prueba de integración de la carrera de versiones; prueba de publicación sin puntajes sobre una versión respondible.

## Trazabilidad

| Comportamiento       | Archivo                                                                                     | Clase o función | Evidencia               |
| -------------------- | ------------------------------------------------------------------------------------------- | --------------- | ----------------------- |
| Listar banco         | [controller](../../../app/src/modules/self-reports/self-report-questions.controller.ts#L33) | `findAll`       | orden `displayOrder`    |
| Publicar versión     | [service](../../../app/src/modules/self-reports/services/self-report-forms.service.ts#L83)  | `createForm`    | transacción y auditoría |
| Conflicto de versión | [DAO](../../../app/src/modules/self-reports/dao/prisma-self-report-form.dao.ts#L95)         | `create`        | P2002 a 409             |
| Versión heredada     | [DAO](../../../app/src/modules/self-reports/dao/prisma-self-report-form.dao.ts#L111)        | `toForm`        | `legacy`                |
