# Alertas y su ciclo de vida

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-146](../../use-cases/monitoring/UC-146-list-alerts.md), [UC-147](../../use-cases/monitoring/UC-147-view-alert-history.md), [UC-148](../../use-cases/monitoring/UC-148-close-alert.md), [UC-149](../../use-cases/monitoring/UC-149-synchronize-risk-alert.md)
- Nombre: Alertas y su ciclo de vida
- Dominio: monitoring (risk)
- Estado: Implementado

## Objetivo

Levantar, mantener y cerrar alertas de riesgo, y permitir a la institución y la Secretaría consultarlas y cerrarlas documentando la acción.

## Actores

ADMIN, SUPERVISOR (lectura), IES_OPERATOR (su IES), Sistema.

## Precondiciones

Existe al menos un esquema de IES (vista `public.v_alerts`); sin él, la lista es vacía.

## Disparador

Cálculo de riesgo (apertura, actualización, cierre automático) o petición HTTP. Las alertas `CUTOFF_MISSING` y `SELF_REPORT_MISSING` las crea el [barrido](missing-record-alerts.md) y comparten estos endpoints.

## Ruta feliz

Sincronización automática ([`prisma-risk.dao.ts:322`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L322)):

1. Busca alertas `RISK_ESCALATION` abiertas del beneficiario, separadas en periodo actual, anteriores y posteriores.
2. Sin riesgo `HIGH`/`MODERATE` ni razón crítica: cierra la actual y las anteriores como recuperadas.
3. Si hay una abierta de un periodo posterior, no hace nada; si no, cierra las anteriores como reemplazadas.
4. Con alerta abierta: añade historial y actualiza razón (y `notified_at = null` si empeora). Sin ella: la crea, salvo que una persona la haya descartado.

Cierre manual:

1. `POST /alerts/{id}/close` con JWT, CSRF y `students:manage`.
2. Lee la alerta de `v_alerts` y valida alcance por IES.
3. En transacción del inquilino: `updateMany` condicionado a `OPEN`, fila en `alert_history` y auditoría `STATUS_CHANGE` ([`risk-overview.service.ts:48`](../../../app/src/modules/risk/services/risk-overview.service.ts#L48), [`prisma-risk-overview.dao.ts:66`](../../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts#L66)).
4. Responde 200 con la alerta cerrada.

## Flujos alternativos

- `status` por defecto `OPEN`; admin y supervisor pueden filtrar por cualquier `iesId` (inexistente: lista vacía).
- Cierre manual de alertas de registros faltantes: permitido; el barrido no las reabre si la causa es anterior al cierre.

## Flujos de excepción

Comunes a todos los endpoints de este documento ([`app.setup.ts:47`](../../../app/src/app.setup.ts#L47), prefijo `/api/v1`):

| HTTP | Condición                                                 | Mensaje / formato                                                                          | Origen                                                                                                         |
| ---- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 401  | Sin JWT válido, sesión o usuario inexistente              | formato por defecto de Nest                                                                | [`auth.module.ts:54`](../../../app/src/modules/auth/auth.module.ts#L54)                                        |
| 403  | El rol no tiene el permiso (deny-by-default)              | formato por defecto de Nest                                                                | [`require-permission.decorator.ts:24`](../../../app/src/common/decorators/require-permission.decorator.ts#L24) |
| 400  | Zod rechaza parámetro, query o cuerpo (objetos estrictos) | formato por defecto de Nest                                                                | [`app.setup.ts:55`](../../../app/src/app.setup.ts#L55)                                                         |
| 429  | Más de 100 peticiones por segundo por usuario o IP        | formato del throttler                                                                      | [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)                                                      |
| 403  | Token CSRF ausente o inválido en POST/PATCH               | `{"statusCode":403,"code":"INVALID_CSRF_TOKEN","message":"Invalid or missing CSRF token"}` | [`csrf.ts:93`](../../../app/src/config/csrf.ts#L93)                                                            |
| 404  | Operador pide `iesId` ajeno                               | `Not Found`                                                                                | [`risk-overview.service.ts:86`](../../../app/src/modules/risk/services/risk-overview.service.ts#L86)           |
| 404  | Alerta inexistente                                        | `Alert not found.`                                                                         | [`risk-overview.service.ts:41`](../../../app/src/modules/risk/services/risk-overview.service.ts#L41)           |
| 404  | Alerta de otra IES                                        | `Not Found`                                                                                | [`scope.service.ts:42`](../../../app/src/modules/auth/services/scope.service.ts#L42)                           |
| 409  | Ya cerrada                                                | `The alert is already closed.`                                                             | [`risk-overview.service.ts:55`](../../../app/src/modules/risk/services/risk-overview.service.ts#L55)           |

## Postcondiciones

Alerta `CLOSED` con `closedAt` y `closingReason`. Sus acciones de seguimiento no cambian (F-MON-010).

## Contrato de API

Headers: `Authorization: Bearer <access-token>`; POST además `X-CSRF-Token` + cookies `csrf_client` y `csrf_token` (en producción con prefijo `__Host-`) ([`csrf.ts:30`](../../../app/src/config/csrf.ts#L30)).

### GET alerts

`GET /api/v1/alerts` · `students:view` · query estricta: `page`, `limit` (1-100), `iesId?`, `status?` (`OPEN` por defecto, `CLOSED`). 200, 400, 401, 403, 404, 429. Más antiguas primero.

```json
{
  "data": [
    {
      "id": "al-1",
      "iesId": "ies-demo",
      "iesName": "IES Demo",
      "beneficiaryId": "ben-demo",
      "studentName": "Estudiante Ficticio",
      "alertType": "RISK_ESCALATION",
      "reason": "Overall risk is HIGH.",
      "status": "OPEN",
      "createdAt": "2027-03-01T10:00:00.000Z",
      "closedAt": null,
      "closingReason": null
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

### GET history

`GET /api/v1/alerts/{id}/history` · `students:view` · `page`, `limit`. 200, 400, 401, 403, 404, 429.

```json
{
  "data": [
    {
      "id": "h-1",
      "riskAssessmentId": "as-1",
      "level": "HIGH",
      "reason": "Overall risk is HIGH.",
      "createdAt": "2027-03-01T10:00:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

### POST close

`POST /api/v1/alerts/{id}/close` · `students:manage` · cuerpo estricto `reason` (1-500). 200, 400, 401, 403, 404, 409, 429. Responde el objeto alerta con `status: "CLOSED"`.

```json
{ "reason": "Entrevista realizada" }
```

## Reglas de negocio

| ID         | Regla                                                                                                                                       | Código                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| BR-MON-023 | Hay a lo sumo una alerta `OPEN` por beneficiario, tipo y periodo (índice único parcial).                                                    | [`20261221190000_alert_followup/migration.sql:27`](../../../app/prisma/tenant/migrations/20261221190000_alert_followup/migration.sql#L27) |
| BR-MON-024 | Riesgo `HIGH` o `MODERATE`, o razón crítica, abre o actualiza la alerta `RISK_ESCALATION` del periodo.                                      | [`prisma-risk.dao.ts:322`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L322)                                                     |
| BR-MON-025 | La alerta se vuelve a notificar solo si empeora el nivel o aparece una causa crítica nueva.                                                 | [`prisma-risk.dao.ts:200`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L200)                                                     |
| BR-MON-026 | Al recuperarse se cierran la alerta del periodo y las de periodos anteriores con `Overall risk decreased.`                                  | [`prisma-risk.dao.ts:328`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L328)                                                     |
| BR-MON-027 | Una alerta de un periodo posterior impide duplicarla desde un periodo viejo; las anteriores se cierran como `Superseded by a later period.` | [`prisma-risk.dao.ts:333`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L333)                                                     |
| BR-MON-028 | Una alerta cerrada por una persona no se reabre salvo que el riesgo se recupere, suba o gane una causa crítica.                             | [`prisma-risk.dao.ts:88`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L88)                                                       |
| BR-MON-029 | Cerrar exige motivo; solo se cierra si está `OPEN` (409 si no); escribe historial y auditoría.                                              | [`risk-overview.service.ts:48`](../../../app/src/modules/risk/services/risk-overview.service.ts#L48)                                      |
| BR-MON-030 | Un operador de IES solo ve y opera su IES; otra IES responde 404.                                                                           | [`risk-overview.service.ts:80`](../../../app/src/modules/risk/services/risk-overview.service.ts#L80)                                      |

## Componentes involucrados

[`risk-overview.controller.ts`](../../../app/src/modules/risk/controllers/risk-overview.controller.ts), [`risk-overview.service.ts`](../../../app/src/modules/risk/services/risk-overview.service.ts), [`prisma-risk-overview.dao.ts`](../../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts) (registrada en [`risk-overview.module.ts:11`](../../../app/src/modules/risk/risk-overview.module.ts#L11)), [`prisma-risk.dao.ts`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts).

## Seguridad

JWT, permiso y alcance por IES (404). SUPERVISOR solo lee; STUDENT no accede. Cierre auditado con motivo; la sincronización automática no se audita (queda en `alert_history`). La razón puede mencionar el autorreporte; no se envía por correo.

## Persistencia

`<ies>.alerts` (índice único parcial `alerts_open_cause_key`, `CHECK` de cierre), `<ies>.alert_history`, vistas `public.v_alerts`, `public.v_beneficiaries`. El cierre concurrente se resuelve con `updateMany ... status=OPEN`: el segundo recibe 409. La sincronización se serializa con el bloqueo consultivo del motor.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["ADMIN"])
  A1(["SUPERVISOR"])
  A2(["IES_OPERATOR"])
  A3(["Sistema"])
  UC146["UC-146 Listar alertas"]
  A0 --> UC146
  A1 --> UC146
  A2 --> UC146
  UC147["UC-147 Consultar historial de una alerta"]
  A0 --> UC147
  A1 --> UC147
  A2 --> UC147
  UC148["UC-148 Cerrar una alerta"]
  A0 --> UC148
  A2 --> UC148
  UC149["UC-149 Abrir, actualizar o cerrar la alerta de riesgo"]
  A3 --> UC149
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  actor O as Operador
  participant C as RiskOverviewController
  participant S as RiskOverviewService
  participant D as PrismaRiskOverviewDao
  participant A as AuditLogger
  O->>C: POST close
  C->>S: close
  S->>D: alert(id)
  S->>S: assertIesAccess
  S->>D: closeAlert en tx
  S->>A: record en tx
  S-->>O: 200 CLOSED
```

### Actividad

```mermaid
flowchart TD
  A["Evaluación general"] --> B{"Elevado o crítico?"}
  B -- "No" --> C["Cerrar actual y anteriores: recuperado"]
  B -- "Si" --> D{"Hay abierta posterior?"}
  D -- "Si" --> Z["Nada"]
  D -- "No" --> E["Cerrar anteriores: reemplazadas"]
  E --> F{"Hay abierta del periodo?"}
  F -- "Si" --> G["Historial y actualizar"]
  F -- "No" --> H{"Descartada por persona sin cambios?"}
  H -- "Si" --> Z
  H -- "No" --> I["Crear alerta"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> OPEN: causa detectada
  OPEN --> OPEN: actualiza o escala
  OPEN --> CLOSED: cierre manual
  OPEN --> CLOSED: recuperado
  OPEN --> CLOSED: reemplazada o resuelta
  CLOSED --> [*]
```

## Pruebas

Existentes: [`risk-overview.e2e-spec.ts`](../../../app/test/risk-overview.e2e-spec.ts) (permisos, alcance, historial, cierre; DAO en memoria), [`academic-tracking.integration-spec.ts:470`](../../../app/test/academic-tracking.integration-spec.ts#L470) (apertura, descarte, recuperación, reemplazo), `app/test/promotions.integration-spec.ts` (razones y escalado).

No cubierto: cierre concurrente contra Prisma, renotificación al escalar, orden y paginación de la lista real.

## Trazabilidad

| Comportamiento  | Archivo                                                                                              | Clase o función             | Evidencia   |
| --------------- | ---------------------------------------------------------------------------------------------------- | --------------------------- | ----------- |
| Sincronización  | [`prisma-risk.dao.ts:322`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L322)                | `PrismaRiskDao.syncAlert`   | integración |
| Descarte humano | [`prisma-risk.dao.ts:88`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L88)                  | `dismissedByPerson`         | integración |
| Cierre          | [`risk-overview.service.ts:48`](../../../app/src/modules/risk/services/risk-overview.service.ts#L48) | `RiskOverviewService.close` | e2e         |
