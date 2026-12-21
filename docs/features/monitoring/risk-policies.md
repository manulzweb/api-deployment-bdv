# Políticas de riesgo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-144](../../use-cases/monitoring/UC-144-view-risk-policy.md), [UC-145](../../use-cases/monitoring/UC-145-configure-risk-policy.md)
- Nombre: Políticas de riesgo
- Dominio: monitoring (risk, risk-policy.ts)
- Estado: Implementado

## Objetivo

Leer las reglas base y configurar la política (modo, pesos, umbrales) global o por IES.

## Actores

ADMIN (API); administrador de base de datos (herramienta de consola `risk:policy`).

## Precondiciones

Sesión ADMIN y CSRF; o acceso al servidor con `DATABASE_URL`.

## Disparador

`GET`/`PATCH /api/v1/risk-policies/{scope}` o `npm run risk:policy -- show|apply`.

## Ruta feliz

1. PATCH con JWT y CSRF; permiso `ies:configure` ([`risk-policy.controller.ts:56`](../../../app/src/modules/risk/controllers/risk-policy.controller.ts#L56)).
2. Validación estricta del cuerpo; `scope = global` se traduce a `null`.
3. Transacción pública: comprueba la IES, lee la política previa, hace `upsert`, encola recálculos de periodos abiertos y audita `CREATE` o `UPDATE` con valor anterior y nuevo ([`risk-policy.service.ts:33`](../../../app/src/modules/risk/services/risk-policy.service.ts#L33)).
4. Responde `{ "queued": n }`. El recálculo lo hace después el [motor](risk-engine.md).

## Flujos alternativos

- GET de una IES sin política propia: `local: null`; sin política global guardada: `global` es la inicial.
- Sin vistas `v_tracking_records` (ninguna IES con esquema): `queued: 0` ([`prisma-policy.dao.ts:46`](../../../app/src/modules/risk/dao/prisma-policy.dao.ts#L46)).
- CLI: `show <scope>` o `apply <scope> <archivo.json> <motivo>`; audita con usuario `system`; no levanta HTTP ni workers ([`risk-policy.ts:21`](../../../app/src/risk-policy.ts#L21)).

## Flujos de excepción

Comunes a todos los endpoints de este documento ([`app.setup.ts:47`](../../../app/src/app.setup.ts#L47), prefijo `/api/v1`):

| HTTP | Condición                                                 | Mensaje / formato                                                                          | Origen                                                                                                         |
| ---- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 401  | Sin JWT válido, sesión o usuario inexistente              | formato por defecto de Nest                                                                | [`auth.module.ts:54`](../../../app/src/modules/auth/auth.module.ts#L54)                                        |
| 403  | El rol no tiene el permiso (deny-by-default)              | formato por defecto de Nest                                                                | [`require-permission.decorator.ts:24`](../../../app/src/common/decorators/require-permission.decorator.ts#L24) |
| 400  | Zod rechaza parámetro, query o cuerpo (objetos estrictos) | formato por defecto de Nest                                                                | [`app.setup.ts:55`](../../../app/src/app.setup.ts#L55)                                                         |
| 429  | Más de 100 peticiones por segundo por usuario o IP        | formato del throttler                                                                      | [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)                                                      |
| 403  | Token CSRF ausente o inválido en POST/PATCH               | `{"statusCode":403,"code":"INVALID_CSRF_TOKEN","message":"Invalid or missing CSRF token"}` | [`csrf.ts:93`](../../../app/src/config/csrf.ts#L93)                                                            |
| 404  | `scope` no es `global` ni una IES                         | `Institution not found.`                                                                   | [`risk-policy.service.ts:21`](../../../app/src/modules/risk/services/risk-policy.service.ts#L21)               |
| 400  | Pesos no suman 100                                        | `Dimension weights must add up to 100.`                                                    | [`risk-policy.schema.ts:58`](../../../app/src/modules/risk/schemas/risk-policy.schema.ts#L58)                  |
| 400  | Indicador ajeno a la dimensión                            | `Unknown indicator for this dimension.`                                                    | [`risk-policy.schema.ts:75`](../../../app/src/modules/risk/schemas/risk-policy.schema.ts#L75)                  |
| 400  | Umbral repetido                                           | `Duplicate threshold.`                                                                     | [`risk-policy.schema.ts:87`](../../../app/src/modules/risk/schemas/risk-policy.schema.ts#L87)                  |

## Postcondiciones

Política reemplazada por completo, trabajos encolados y auditoría. Los trabajos aparcados se cuentan pero siguen aparcados (F-MON-001).

## Contrato de API

Headers: `Authorization: Bearer <access-token>`; PATCH además `X-CSRF-Token` + cookies `csrf_client` y `csrf_token` (en producción con prefijo `__Host-`) ([`csrf.ts:30`](../../../app/src/config/csrf.ts#L30)). Path `scope`: `global` o id de IES. Sin query.

### GET politica

`GET /api/v1/risk-policies/{scope}` · 200, 400, 401, 403, 404, 429. Respuesta: `baseline` (reglas), `global` (política), `local` (política o `null`).

```json
{
  "baseline": [
    {
      "dimension": "ACADEMIC",
      "indicator": "normalized_grade",
      "operator": "<",
      "value": 64,
      "level": "HIGH"
    }
  ],
  "global": {
    "mode": "WORST",
    "weights": {
      "ACADEMIC": 25,
      "WELLBEING": 25,
      "LIFE_PROJECT": 25,
      "CONDONATION": 25
    },
    "rules": []
  },
  "local": null
}
```

### PATCH politica

`PATCH /api/v1/risk-policies/{scope}` · 200, 400, 401, 403, 404, 429. Cuerpo estricto:

| Campo            | Tipo y restricciones                                                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `policy.mode`    | `WORST` o `WEIGHTED`                                                                                                                     |
| `policy.weights` | `ACADEMIC`, `WELLBEING`, `LIFE_PROJECT`, `CONDONATION`: 0-100, suma 100                                                                  |
| `policy.rules`   | máx. 100: `dimension`, `indicator` (1-100, snake_case), `operator` (`< <= > >= = !=`), `value` (-99999.99 a 99999.99), `level` (`MINIMAL | LOW | MODERATE | HIGH`) |
| `reason`         | 1-500                                                                                                                                    |

```json
{
  "policy": {
    "mode": "WEIGHTED",
    "weights": {
      "ACADEMIC": 40,
      "WELLBEING": 20,
      "LIFE_PROJECT": 20,
      "CONDONATION": 20
    },
    "rules": [
      {
        "dimension": "OVERALL",
        "indicator": "score",
        "operator": ">=",
        "value": 60,
        "level": "HIGH"
      }
    ]
  },
  "reason": "Ajuste del comité"
}
```

```json
{ "queued": 42 }
```

En modo `WEIGHTED` con reglas `OVERALL`, un puntaje que no cumpla ninguna queda `MINIMAL` ([`calculate-risk.ts:162`](../../../app/src/modules/risk/rules/calculate-risk.ts#L162)).

## Reglas de negocio

| ID         | Regla                                                                                                                   | Código                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| BR-MON-019 | Los pesos de las cuatro dimensiones deben sumar 100 (tolerancia 1e-6).                                                  | [`risk-policy.schema.ts:48`](../../../app/src/modules/risk/schemas/risk-policy.schema.ts#L48)    |
| BR-MON-020 | Máximo 100 reglas, indicador válido para su dimensión, sin umbrales duplicados y sin nivel `NO_DATA`.                   | [`risk-policy.schema.ts:61`](../../../app/src/modules/risk/schemas/risk-policy.schema.ts#L61)    |
| BR-MON-021 | Cambiar la política la reemplaza completa, encola los registros de periodos abiertos y audita, en una sola transacción. | [`risk-policy.service.ts:33`](../../../app/src/modules/risk/services/risk-policy.service.ts#L33) |
| BR-MON-022 | `scope` es `global` o el id de una IES existente; sin política propia `local` es `null` (hereda).                       | [`risk-policy.service.ts:23`](../../../app/src/modules/risk/services/risk-policy.service.ts#L23) |

## Componentes involucrados

[`risk-policy.controller.ts`](../../../app/src/modules/risk/controllers/risk-policy.controller.ts), [`risk-policy.service.ts`](../../../app/src/modules/risk/services/risk-policy.service.ts), [`prisma-policy.dao.ts`](../../../app/src/modules/risk/dao/prisma-policy.dao.ts) (registrada en [`risk-policy.module.ts:8`](../../../app/src/modules/risk/risk-policy.module.ts#L8)), [`risk-policy.schema.ts`](../../../app/src/modules/risk/schemas/risk-policy.schema.ts), [`risk-policy.ts`](../../../app/src/risk-policy.ts).

## Seguridad

Solo ADMIN tiene `ies:configure` ([`index.ts:52`](../../../app/src/common/enums/index.ts#L52)). Sin alcance adicional. Auditoría en la misma transacción. La CLI no autentica usuarios: su control es el acceso al servidor y a la base.

## Persistencia

`public.risk_policies` (PK `scope`, `CHECK` coherente con `ies_id`), `public.risk_jobs` (upsert masivo), `public.audit_logs`. Una transacción; sin control de versión: la última escritura gana.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["ADMIN"])
  A1(["operador de BD (CLI)"])
  UC144["UC-144 Consultar política de riesgo"]
  A0 --> UC144
  A1 --> UC144
  UC145["UC-145 Configurar política de riesgo"]
  A0 --> UC145
  A1 --> UC145
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  actor A as Admin
  participant C as RiskPolicyController
  participant S as RiskPolicyService
  participant D as PrismaPolicyDao
  A->>C: PATCH politica
  C->>S: configure
  S->>D: find, store, enqueue en tx
  S->>S: audit.record
  S-->>A: 200 queued
```

### Actividad

```mermaid
flowchart TD
  A["PATCH risk-policies"] --> B{"Cuerpo válido?"}
  B -- "No" --> E["400"]
  B --> C{"IES existe o global?"}
  C -- "No" --> N["404"]
  C --> D["Guardar, encolar y auditar"]
  D --> F["200 queued"]
```

### Estados

No aplica: la funcionalidad no tiene ciclo de vida propio.

## Pruebas

Existentes: [`calculate-risk.spec.ts:126`](../../../app/src/modules/risk/rules/calculate-risk.spec.ts#L126) (validación), [`academic-tracking.e2e-spec.ts:551`](../../../app/test/academic-tracking.e2e-spec.ts#L551) (cambios, alcance y actor), [`academic-tracking.integration-spec.ts:516`](../../../app/test/academic-tracking.integration-spec.ts#L516) (efecto del cambio).

No cubierto: CLI `risk-policy.ts`, encolado real sobre trabajos aparcados, concurrencia de dos PATCH.

## Trazabilidad

| Comportamiento        | Archivo                                                                                          | Clase o función               | Evidencia            |
| --------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------- | -------------------- |
| Reemplazo y auditoría | [`risk-policy.service.ts:33`](../../../app/src/modules/risk/services/risk-policy.service.ts#L33) | `RiskPolicyService.configure` | una transacción      |
| Encolado              | [`prisma-policy.dao.ts:41`](../../../app/src/modules/risk/dao/prisma-policy.dao.ts#L41)          | `PrismaPolicyDao.enqueue`     | no reinicia attempts |
| Validación            | [`risk-policy.schema.ts:61`](../../../app/src/modules/risk/schemas/risk-policy.schema.ts#L61)    | `riskPolicySchema`            | spec                 |
