# Consulta, explicación y recálculo de riesgo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-141](../../use-cases/monitoring/UC-141-recalculate-beneficiary-risk.md), [UC-142](../../use-cases/monitoring/UC-142-view-risk-assessments.md), [UC-143](../../use-cases/monitoring/UC-143-explain-risk-level.md)
- Nombre: Consulta, explicación y recálculo de riesgo
- Dominio: monitoring (risk)
- Estado: Implementado

## Objetivo

Consultar el historial, los niveles vigentes y la explicación del riesgo de un beneficiario, y forzar un recálculo justificado.

## Actores

ADMIN, SUPERVISOR, IES_OPERATOR (su IES), STUDENT (solo historial y vigentes propios).

## Precondiciones

Sesión válida; el beneficiario existe en el índice de IES y está dentro del alcance.

## Disparador

Petición HTTP.

## Ruta feliz

Recálculo manual:

1. `POST .../recalculate` con JWT y CSRF ([`risk.controller.ts:91`](../../../app/src/modules/risk/risk.controller.ts#L91)).
2. Permiso `students:manage`; validación de ids y `reason`.
3. Resuelve la IES del beneficiario (404 si no existe) y valida alcance ([`risk.service.ts:27`](../../../app/src/modules/risk/services/risk.service.ts#L27)).
4. Comprueba que el periodo exista y el estado sea seguido ([`risk.service.ts:76`](../../../app/src/modules/risk/services/risk.service.ts#L76)).
5. En transacción del inquilino ejecuta el [motor](risk-engine.md) y audita `UPDATE risk_assessments` ([`risk.service.ts:79`](../../../app/src/modules/risk/services/risk.service.ts#L79)).
6. Responde 200 con la última evaluación por dimensión, ordenada por nombre ([`risk.mapper.ts:22`](../../../app/src/modules/risk/mapper/risk.mapper.ts#L22)).

Las lecturas resuelven IES y alcance, leen del esquema de la IES y no crean evaluaciones ni consumen trabajos ([`risk.service.ts:49`](../../../app/src/modules/risk/services/risk.service.ts#L49)).

## Flujos alternativos

- Recálculo sin cambios: devuelve las filas vigentes y aun así audita.
- Historial sin filas: 200 con `data: []`.
- No ADMIN: `appliedRules: null` en historial, vigentes y recálculo.

## Flujos de excepción

Comunes a todos los endpoints de este documento ([`app.setup.ts:47`](../../../app/src/app.setup.ts#L47), prefijo `/api/v1`):

| HTTP | Condición                                                 | Mensaje / formato                                                                          | Origen                                                                                                         |
| ---- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 401  | Sin JWT válido, sesión o usuario inexistente              | formato por defecto de Nest                                                                | [`auth.module.ts:54`](../../../app/src/modules/auth/auth.module.ts#L54)                                        |
| 403  | El rol no tiene el permiso (deny-by-default)              | formato por defecto de Nest                                                                | [`require-permission.decorator.ts:24`](../../../app/src/common/decorators/require-permission.decorator.ts#L24) |
| 400  | Zod rechaza parámetro, query o cuerpo (objetos estrictos) | formato por defecto de Nest                                                                | [`app.setup.ts:55`](../../../app/src/app.setup.ts#L55)                                                         |
| 429  | Más de 100 peticiones por segundo por usuario o IP        | formato del throttler                                                                      | [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)                                                      |
| 403  | Token CSRF ausente o inválido en POST/PATCH               | `{"statusCode":403,"code":"INVALID_CSRF_TOKEN","message":"Invalid or missing CSRF token"}` | [`csrf.ts:93`](../../../app/src/config/csrf.ts#L93)                                                            |
| 404  | Beneficiario inexistente o fuera de alcance               | `Not Found`                                                                                | [`risk.service.ts:29`](../../../app/src/modules/risk/services/risk.service.ts#L29)                             |
| 404  | Sin evaluación del periodo (vigentes, explicación)        | `Assessment not found.`                                                                    | [`risk.service.ts:53`](../../../app/src/modules/risk/services/risk.service.ts#L53)                             |
| 404  | Periodo inexistente (recálculo)                           | `Period not found.`                                                                        | [`risk.service.ts:77`](../../../app/src/modules/risk/services/risk.service.ts#L77)                             |
| 409  | Estado no seguido                                         | `Risk is not recalculated for this beneficiary status.`                                    | [`risk.service.ts:44`](../../../app/src/modules/risk/services/risk.service.ts#L44)                             |
| 409  | Periodo no abierto para la IES                            | `Risk can only be recalculated for an open period.`                                        | [`risk.service.ts:82`](../../../app/src/modules/risk/services/risk.service.ts#L82)                             |

## Postcondiciones

Las lecturas no modifican nada. El recálculo puede añadir evaluaciones, cambiar alertas y siempre deja auditoría.

## Contrato de API

Headers: `Authorization: Bearer <access-token>`; el POST además `X-CSRF-Token` + cookies `csrf_client` y `csrf_token` (en producción con prefijo `__Host-`) ([`csrf.ts:30`](../../../app/src/config/csrf.ts#L30)). Los ids (`beneficiaryId`, `periodId`) son cadenas de 1 a 100 caracteres sin espacios en los extremos ([`text.schema.ts:6`](../../../app/src/common/schemas/text.schema.ts#L6)).

### GET historial

`GET /api/v1/beneficiaries/{beneficiaryId}/risk-assessments` · permiso `reports:view` · query: `page` (>=1, 1), `limit` (1-100, 20), `periodId?`, `dimension?` (`ACADEMIC|WELLBEING|LIFE_PROJECT|CONDONATION|OVERALL`). Códigos 200, 400, 401, 403, 404, 429. Más recientes primero.

```json
{
  "data": [
    {
      "id": "as-1",
      "beneficiaryId": "ben-demo",
      "periodId": "per-demo",
      "dimension": "OVERALL",
      "level": "MODERATE",
      "trend": "STABLE",
      "score": 66.67,
      "calculatedAt": "2027-03-01T12:00:00.000Z",
      "appliedRules": null
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

### GET vigentes

`GET /api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}` · `reports:view` · 200, 400, 401, 403, 404, 429.

```json
{
  "beneficiaryId": "ben-demo",
  "periodId": "per-demo",
  "assessments": [
    {
      "id": "as-1",
      "beneficiaryId": "ben-demo",
      "periodId": "per-demo",
      "dimension": "ACADEMIC",
      "level": "MODERATE",
      "trend": null,
      "score": 66.67,
      "calculatedAt": "2027-03-01T12:00:00.000Z",
      "appliedRules": null
    }
  ]
}
```

### POST recalculate

`POST /api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}/recalculate` · `students:manage` · 200, 400, 401, 403, 404, 409, 429. Cuerpo estricto: `reason` (string con trim, 1-500). Respuesta igual a «vigentes».

```json
{ "reason": "Revisión tras tutoría" }
```

### GET explicacion

`GET /api/v1/beneficiaries/{beneficiaryId}/risk-explanations?periodId={periodId}` · `students:view` · `periodId` obligatorio · 200, 400, 401, 403, 404, 429. Devuelve `overall` (`level`, `score`, `mode`, `contributions`, `criticalReasons`) y `dimensions[]` con `indicators[]` (`indicator`, `actual`, `level`, `rule` o `null`).

```json
{
  "beneficiaryId": "ben-demo",
  "periodId": "per-demo",
  "calculatedAt": "2027-03-01T12:00:00.000Z",
  "overall": {
    "level": "HIGH",
    "score": 100,
    "mode": "WORST",
    "contributions": [
      { "dimension": "ACADEMIC", "level": "HIGH", "weight": 25 }
    ],
    "criticalReasons": ["Beneficiary was not promoted."]
  },
  "dimensions": [
    {
      "dimension": "ACADEMIC",
      "level": "HIGH",
      "score": 100,
      "indicators": [
        {
          "indicator": "not_promoted",
          "actual": 1,
          "level": "HIGH",
          "rule": { "operator": "=", "value": 1, "level": "HIGH" }
        }
      ]
    }
  ]
}
```

## Reglas de negocio

| ID         | Regla                                                                                                              | Código                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| BR-MON-014 | El recálculo manual exige motivo (1-500), periodo existente y beneficiario en estado seguido.                      | [`risk.service.ts:69`](../../../app/src/modules/risk/services/risk.service.ts#L69)                     |
| BR-MON-015 | Todo recálculo manual exitoso se audita en la misma transacción, aunque no cambie el resultado.                    | [`risk.service.ts:85`](../../../app/src/modules/risk/services/risk.service.ts#L85)                     |
| BR-MON-016 | Solo `ADMIN` recibe `appliedRules` en historial, vigentes y recálculo.                                             | [`risk.mapper.ts:18`](../../../app/src/modules/risk/mapper/risk.mapper.ts#L18)                         |
| BR-MON-017 | El alcance se valida sobre el beneficiario leído de la BD; fuera de alcance responde 404.                          | [`risk.service.ts:27`](../../../app/src/modules/risk/services/risk.service.ts#L27)                     |
| BR-MON-018 | La explicación muestra, por indicador, el valor, el nivel y el umbral que lo fijó, más aportes y razones críticas. | [`risk-explanation.mapper.ts:52`](../../../app/src/modules/risk/mapper/risk-explanation.mapper.ts#L52) |

## Componentes involucrados

[`risk.controller.ts`](../../../app/src/modules/risk/risk.controller.ts), [`risk-explanation.controller.ts`](../../../app/src/modules/risk/controllers/risk-explanation.controller.ts), [`risk.service.ts`](../../../app/src/modules/risk/services/risk.service.ts), [`risk.mapper.ts`](../../../app/src/modules/risk/mapper/risk.mapper.ts), [`risk-explanation.mapper.ts`](../../../app/src/modules/risk/mapper/risk-explanation.mapper.ts), [`risk-api.schema.ts`](../../../app/src/modules/risk/schemas/risk-api.schema.ts), [`prisma-risk.dao.ts`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts).

## Seguridad

JWT + permiso + alcance por beneficiario (`ScopeService.assertStudentAccess`, 404). La explicación entrega valores de indicadores de bienestar y umbrales a SUPERVISOR, que no tiene `wellbeing:view`, y a operadores, aunque el resto de endpoints reserva `appliedRules` a ADMIN (F-MON-002). Las lecturas no se auditan; el recálculo sí. Sin límite específico de abuso más allá del global.

## Persistencia

Lectura de `<ies>.risk_assessments`, `public.academic_periods`; escritura solo en el recálculo (ver motor) y en `public.audit_logs`. El historial lee filas y total en una transacción `REPEATABLE READ` ([`prisma-risk.dao.ts:285`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L285)).

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["ADMIN"])
  A1(["SUPERVISOR"])
  A2(["IES_OPERATOR"])
  A3(["STUDENT"])
  UC141["UC-141 Recalcular riesgo manualmente"]
  A0 --> UC141
  A2 --> UC141
  UC142["UC-142 Consultar evaluaciones de riesgo"]
  A0 --> UC142
  A1 --> UC142
  A2 --> UC142
  A3 --> UC142
  UC143["UC-143 Consultar la explicación del riesgo"]
  A0 --> UC143
  A1 --> UC143
  A2 --> UC143
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  actor U as Operador
  participant C as RiskController
  participant S as RiskService
  participant Sc as ScopeService
  participant E as RiskEngine
  participant A as AuditLogger
  U->>C: POST recalculate con reason
  C->>S: recalculate
  S->>Sc: assertStudentAccess
  S->>E: recalculate en tx
  E-->>S: evaluaciones
  S->>A: record en la misma tx
  S-->>U: 200
```

### Actividad

```mermaid
flowchart TD
  A["POST recalculate"] --> B{"JWT, CSRF, permiso, cuerpo"}
  B -- "falla" --> E["401, 403 o 400"]
  B --> C{"Beneficiario en alcance?"}
  C -- "No" --> N["404"]
  C --> D{"Periodo existe y estado seguido?"}
  D -- "No" --> F["404 o 409"]
  D --> G["Calcular en transacción"]
  G --> H{"Periodo abierto?"}
  H -- "No" --> F
  H --> I["Auditar y responder 200"]
```

### Estados

No aplica: la funcionalidad no tiene ciclo de vida propio.

## Pruebas

Existentes: [`risk.service.spec.ts`](../../../app/src/modules/risk/services/risk.service.spec.ts) (estados), [`risk-explanation.mapper.spec.ts`](../../../app/src/modules/risk/mapper/risk-explanation.mapper.spec.ts), [`academic-tracking.e2e-spec.ts:468`](../../../app/test/academic-tracking.e2e-spec.ts#L468) (aislamiento de lecturas y recálculo).

No cubierto: endpoint HTTP de explicación (permisos y 400 por `periodId`), paginación y filtros del historial, 404 `Period not found.`. Recomendado: prueba de autorización de la explicación por rol.

## Trazabilidad

| Comportamiento           | Archivo                                                                                                | Clase o función           | Evidencia           |
| ------------------------ | ------------------------------------------------------------------------------------------------------ | ------------------------- | ------------------- |
| Alcance por beneficiario | [`risk.service.ts:27`](../../../app/src/modules/risk/services/risk.service.ts#L27)                     | `RiskService.student`     | assertStudentAccess |
| Recálculo auditado       | [`risk.service.ts:69`](../../../app/src/modules/risk/services/risk.service.ts#L69)                     | `RiskService.recalculate` | audit.record en tx  |
| Ocultar reglas           | [`risk.mapper.ts:8`](../../../app/src/modules/risk/mapper/risk.mapper.ts#L8)                           | `toResponse`              | solo ADMIN          |
| Explicación              | [`risk-explanation.mapper.ts:52`](../../../app/src/modules/risk/mapper/risk-explanation.mapper.ts#L52) | `RiskExplanationMapper`   | spec                |
