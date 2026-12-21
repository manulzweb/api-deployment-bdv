# Consulta de autorreportes

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

## Identificación

- **Casos de uso:** [UC-105](../../use-cases/student-support/UC-105-list-self-reports.md), [UC-106](../../use-cases/student-support/UC-106-view-self-report.md)
- **Dominio:** student-support · **Estado:** Implementado (la visibilidad para el estudiante es provisional según el código).

## Objetivo

Listar y ver autorreportes dentro del alcance del usuario, ocultando respuestas y puntajes a quien no corresponde.

## Actores

ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT (todos tienen `reports:view`).

## Precondiciones

Sesión vigente.

## Disparador

Consulta de la lista o de un detalle.

## Ruta feliz

1. `GET /api/v1/self-reports` con filtros opcionales; guardas y Zod.
2. `restrictToScope`: operador limitado a su IES, estudiante a su becario e IES, ADMIN y SUPERVISOR sin límite ([service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L131)).
3. SQL parametrizado sobre `public.v_self_reports` y `v_beneficiaries`, orden `submitted_at DESC, id` ([DAO](../../../app/src/modules/self-reports/dao/prisma-self-report.dao.ts#L131)).
4. `200` con filas sin respuestas y `meta`.

Detalle: se valida la identidad del estudiante, se busca el id en todas las IES, `assertStudentAccess` (404 fuera de alcance) y se decide visibilidad ([visibility](../../../app/src/modules/self-reports/rules/answer-visibility.ts#L15)): ADMIN recibe `form` con puntajes y `answers`; el estudiante propietario recibe ambos sin puntajes; SUPERVISOR e IES_OPERATOR reciben `null` en ambos, pero sí la tendencia.

## Flujos alternativos

- Filtro `iesId` ajeno al alcance: página vacía, no error.
- Vistas consolidadas inexistentes: lista vacía y 404 en detalle.
- Fila del formato antiguo: `legacyAnswers: true`, `answers: []`.

## Flujos de excepción

| HTTP      | Mensaje                                                | Condición                        | Origen                                                                                                                                                                  |
| --------- | ------------------------------------------------------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400       | `dateFrom cannot be after dateTo.` u otros Zod         | filtros inválidos o desconocidos | [query schema](../../../app/src/modules/self-reports/schemas/self-report-query.schema.ts#L39)                                                                           |
| 401 / 403 | guardas                                                | sin sesión / sin permiso         | decorador                                                                                                                                                               |
| 404       | `Not Found`                                            | inexistente o fuera de alcance   | [service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L97), [ScopeService](../../../app/src/modules/auth/services/scope.service.ts#L48) |
| 409       | `The student account is not linked to an institution.` | estudiante sin IES               | [identity](../../../app/src/modules/self-reports/rules/student-identity.ts#L18)                                                                                         |
| 500       | `The stored self-report could not be read.`            | versión respondida ausente       | [service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L124)                                                                             |

## Postcondiciones

Sin cambios. La lectura no se audita (F-STS-004).

## Contrato de API

Headers: `Authorization: Bearer <token>`. Sin cuerpo.

### GET /api/v1/self-reports

| Query                | Tipo y restricción                                                |
| -------------------- | ----------------------------------------------------------------- |
| `page`, `limit`      | ≥1 (defecto 1); 1 a 100 (defecto 20)                              |
| `dateFrom`, `dateTo` | ISO 8601; sin hora = inicio o fin del día en `-05:00`; inclusivos |
| `documentNumber`     | 1 a 30, coincidencia exacta                                       |
| `iesId`, `programId` | identificador 1 a 100                                             |

Filas: `id, submittedAt, beneficiaryId, fullName, documentNumber, trend|null, iesId, iesName|null, programId, programName|null, periodId, windowName, formId`. IES y programa son los actuales del becario, no los del envío. Códigos 200, 400, 401, 403, 409.

```
GET /api/v1/self-reports?dateFrom=2027-03-01&dateTo=2027-03-31&limit=20
```

```json
{
  "data": [
    {
      "id": "<uuid>",
      "submittedAt": "2027-03-10T15:00:00.000Z",
      "beneficiaryId": "<id>",
      "fullName": "Estudiante Ficticio",
      "documentNumber": "0000000001",
      "trend": "NEUTRAL",
      "iesId": "<ies>",
      "iesName": "IES Ficticia",
      "programId": "<prog>",
      "programName": "Programa Ficticio",
      "periodId": "<periodo>",
      "windowName": "Marzo",
      "formId": "<uuid>"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

### GET /api/v1/self-reports/{id}

Fila anterior más `legacyAnswers`, `form {id,version,questions[]}|null`, `answers [{questionId,optionId|null,answerText|null}]|null`. Códigos 200, 400, 401, 403, 404, 409, 500.

## Reglas de negocio

| ID         | Regla                                                                    | Código                                                                                      |
| ---------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| BR-STS-014 | El alcance restringe los filtros; fuera de alcance es 404 o página vacía | [service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L92)  |
| BR-STS-015 | Respuestas visibles solo a ADMIN y al estudiante propietario             | [visibility](../../../app/src/modules/self-reports/rules/answer-visibility.ts#L15)          |
| BR-STS-016 | Puntajes visibles solo a ADMIN                                           | [visibility](../../../app/src/modules/self-reports/rules/answer-visibility.ts#L27)          |
| BR-STS-017 | El detalle usa la versión respondida, no la activa                       | [service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L114) |

## Componentes involucrados

[Controller](../../../app/src/modules/self-reports/self-reports.controller.ts#L82), [QueryService](../../../app/src/modules/self-reports/services/self-report-query.service.ts), `ScopeService`, [PrismaSelfReportDao](../../../app/src/modules/self-reports/dao/prisma-self-report.dao.ts), [row schema](../../../app/src/modules/self-reports/dao/self-report-row.schema.ts), [SelfReportMapper](../../../app/src/modules/self-reports/mapper/self-report.mapper.ts). También [SelfReportCompletionService](../../../app/src/modules/self-reports/services/self-report-completion.service.ts) expone a promociones los becarios con algún envío en el periodo (no es un endpoint).

## Seguridad

Capas comunes a todos los endpoints: prefijo `/api/v1` ([app.setup.ts](../../../app/src/app.setup.ts#L47)); autorización deny-by-default y `@RequirePermission` ([require-permission.decorator.ts](../../../app/src/common/decorators/require-permission.decorator.ts)); permisos por rol ([enums](../../../app/src/common/enums/index.ts)); límite de 100 peticiones por segundo por cuenta (o IP sin usuario) ([throttle.ts](../../../app/src/config/throttle.ts), [client-throttler.guard.ts](../../../app/src/common/guards/client-throttler.guard.ts)); las escrituras exigen además `X-CSRF-Token` ([csrf.ts](../../../app/src/config/csrf.ts), exenciones en [app.setup.ts](../../../app/src/app.setup.ts#L74)). Formatos de error: ver [índice de API](../../api/student-support.md#errores-comunes). Datos sensibles: tendencia junto a nombre y documento visible a operador y supervisor (F-STS-005); respuestas sin `Cache-Control: no-store` (F-STS-006); documento en la query string (F-STS-007). SQL con parámetros enlazados.

## Persistencia

Solo lectura: vistas `public.v_self_reports`, `public.v_beneficiaries`, tablas `public.ies`, `public.programs`, `public.self_report_forms` y `self_report_answers` de cada IES. Lista y conteo son consultas separadas sin instantánea común (F-STS-008).

## Diagramas

```mermaid
flowchart LR
  U["Usuario con reports:view"] --> A(("UC-105 Listar"))
  U --> B(("UC-106 Ver detalle"))
```

```mermaid
sequenceDiagram
  actor U as Usuario
  participant S as QueryService
  participant Sc as ScopeService
  participant DB as PostgreSQL
  U->>S: GET /self-reports/id
  S->>DB: buscar en vistas y respuestas
  S->>Sc: assertStudentAccess
  S->>DB: versión respondida si puede ver
  S-->>U: detalle
```

```mermaid
flowchart TD
  A["Buscar id"] --> B{"Existe y en alcance"}
  B -- no --> C["404"]
  B -- sí --> D{"ADMIN o propietario"}
  D -- no --> E["form y answers en null"]
  D -- sí --> F["form y answers, puntajes solo ADMIN"]
```

Sin ciclo de vida propio (solo lectura).

## Pruebas

- Existentes: [query.service.spec](../../../app/src/modules/self-reports/services/self-report-query.service.spec.ts) (alcance, filtros, visibilidad), [visibility.spec](../../../app/src/modules/self-reports/rules/answer-visibility.spec.ts), [query.schema.spec](../../../app/src/modules/self-reports/schemas/self-report-query.schema.spec.ts), [e2e](../../../app/test/self-reports.e2e-spec.ts#L527), [integración](../../../app/test/self-reports.integration-spec.ts#L748).
- No cubiertos: vistas inexistentes; id duplicado entre esquemas; `dateTo` en el límite del día contra PostgreSQL.
- Recomendados: los anteriores.

## Trazabilidad

| Comportamiento    | Archivo                                                                                    | Clase o función | Evidencia         |
| ----------------- | ------------------------------------------------------------------------------------------ | --------------- | ----------------- |
| Lista con alcance | [service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L51) | `findAll`       | `restrictToScope` |
| Detalle           | [service](../../../app/src/modules/self-reports/services/self-report-query.service.ts#L92) | `findOne`       | 404 y visibilidad |
| Filtros SQL       | [DAO](../../../app/src/modules/self-reports/dao/prisma-self-report.dao.ts#L232)            | `toWhere`       | `Prisma.sql`      |
