# Analítica del tablero

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-159](../../use-cases/monitoring/UC-159-view-dashboard-analytics.md)
- Nombre: Analítica del tablero
- Dominio: monitoring (dashboard)
- Estado: Implementado

## Objetivo

Entregar agregados de beneficiarios, seguimiento, riesgo y planes de condonación dentro del alcance del usuario.

## Actores

Cualquier usuario autenticado (`@Can.Anyone()`).

## Precondiciones

Existen las vistas `public.v_*` (no se comprueba, F-MON-006).

## Disparador

`GET /api/v1/dashboard/analytics`.

## Ruta feliz

1. JWT ([`dashboard.controller.ts:24`](../../../app/src/modules/dashboard/dashboard.controller.ts#L24)).
2. Query estricta.
3. Calcula el alcance: operador su IES; estudiante él mismo; global sin filtro o la IES pedida ([`dashboard.service.ts:33`](../../../app/src/modules/dashboard/dashboard.service.ts#L33)).
4. Ejecuta 7 consultas agregadas en paralelo ([`dashboard.service.ts:64`](../../../app/src/modules/dashboard/dashboard.service.ts#L64)).
5. Convierte conteos, calcula `completionPct` (1 decimal) y `withoutData`; valida la salida con Zod.

## Flujos alternativos

- Sin datos: ceros, promedios `null`, `byInstitution: []`.
- Incluye beneficiarios de todos los estados, a diferencia del semáforo (F-MON-018).

## Flujos de excepción

Comunes a todos los endpoints de este documento ([`app.setup.ts:47`](../../../app/src/app.setup.ts#L47), prefijo `/api/v1`):

| HTTP | Condición                                                         | Mensaje / formato           | Origen                                                                                   |
| ---- | ----------------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------- |
| 401  | Sin JWT válido, sesión o usuario inexistente                      | formato por defecto de Nest | [`auth.module.ts:54`](../../../app/src/modules/auth/auth.module.ts#L54)                  |
| 400  | Zod rechaza parámetro, query o cuerpo (objetos estrictos)         | formato por defecto de Nest | [`app.setup.ts:55`](../../../app/src/app.setup.ts#L55)                                   |
| 429  | Más de 100 peticiones por segundo por usuario o IP                | formato del throttler       | [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)                                |
| 404  | IES ajena (operador o estudiante), o estudiante que envía `iesId` | `Not Found`                 | [`dashboard.service.ts:34`](../../../app/src/modules/dashboard/dashboard.service.ts#L34) |

## Postcondiciones

Solo lectura.

## Contrato de API

Headers: `Authorization: Bearer <access-token>`.

### GET analytics

`GET /api/v1/dashboard/analytics` · cualquier autenticado · query estricta: `periodId?`, `iesId?`, `programId?` (cadenas no vacías), `cohortYear?` (1900-9999), `sex?` (`FEMALE|MALE|OTHER|NOT_REPORTED`). 200, 400, 401, 404, 429 (`openapi.json` solo declara 200 y 401, F-MON-017).

```json
{
  "beneficiaries": { "total": 2, "active": 2, "byStatus": { "ACTIVE": 2 } },
  "tracking": {
    "total": 2,
    "closed": 1,
    "pending": 1,
    "completionPct": 50,
    "normalizedGrade": 78.5,
    "attendancePct": 92,
    "passed": 1,
    "atRisk": 0,
    "failed": 0
  },
  "risk": {
    "high": 1,
    "withoutData": 0,
    "byLevel": { "HIGH": 1, "LOW": 1 },
    "byDimension": { "OVERALL": { "HIGH": 1, "LOW": 1 } }
  },
  "plans": { "total": 1, "inProgress": 1, "pendingReview": 0 },
  "byInstitution": [
    {
      "iesId": "ies-demo",
      "name": "IES Demo",
      "beneficiaries": 2,
      "highRisk": 1,
      "riskByLevel": { "HIGH": 1, "LOW": 1 },
      "pendingTracking": 1
    }
  ]
}
```

## Reglas de negocio

| ID         | Regla                                                                                                          | Código                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| BR-MON-049 | El alcance del usuario acota los datos: operador a su IES, estudiante a sí mismo; pedir otra IES responde 404. | [`dashboard.service.ts:33`](../../../app/src/modules/dashboard/dashboard.service.ts#L33) |
| BR-MON-050 | Los agregados de riesgo usan una fila vigente por estudiante y dimensión.                                      | [`dashboard.service.ts:53`](../../../app/src/modules/dashboard/dashboard.service.ts#L53) |

## Componentes involucrados

[`dashboard.module.ts`](../../../app/src/modules/dashboard/dashboard.module.ts), [`dashboard.controller.ts`](../../../app/src/modules/dashboard/dashboard.controller.ts), [`dashboard.service.ts`](../../../app/src/modules/dashboard/dashboard.service.ts) (usa `PrismaService` directamente, sin DAO), [`dashboard.schema.ts`](../../../app/src/modules/dashboard/dashboard.schema.ts).

## Seguridad

JWT y alcance; sin permiso específico. SQL parametrizado con `Prisma.sql`. No se audita. Sin caché ni límite propio para consultas costosas.

## Persistencia

`public.v_beneficiaries`, `v_tracking_records`, `v_risk_assessments`, `v_condonation_plans`, `academic_periods`, `ies`. Consultas sin transacción común: los agregados pueden corresponder a instantes distintos.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["ADMIN"])
  A1(["SUPERVISOR"])
  A2(["IES_OPERATOR"])
  A3(["STUDENT"])
  UC159["UC-159 Consultar la analítica del tablero"]
  A0 --> UC159
  A1 --> UC159
  A2 --> UC159
  A3 --> UC159
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  actor U as Usuario
  participant C as DashboardController
  participant S as DashboardService
  participant DB as PostgreSQL
  U->>C: GET analytics
  C->>S: analytics
  S->>S: filterFor
  S->>DB: 7 consultas
  S-->>U: 200
```

### Actividad

```mermaid
flowchart TD
  A["GET analytics"] --> B{"iesId compatible con alcance?"}
  B -- "No" --> N["404"]
  B --> C["7 consultas en paralelo"]
  C --> D["Componer y validar"]
```

### Estados

No aplica: la funcionalidad no tiene ciclo de vida propio.

## Pruebas

Existentes: `app/test/academic-tracking.integration-spec.ts` (agregados con datos reales y alcance de operador).

No cubierto: ninguna prueba HTTP, alcance de estudiante, IES ajena, base sin vistas, filtros `sex`/`cohortYear`/`programId`.

## Trazabilidad

| Comportamiento | Archivo                                                                                  | Clase o función | Evidencia              |
| -------------- | ---------------------------------------------------------------------------------------- | --------------- | ---------------------- |
| Alcance        | [`dashboard.service.ts:33`](../../../app/src/modules/dashboard/dashboard.service.ts#L33) | `analytics`     | integración (operador) |
| Riesgo vigente | [`dashboard.service.ts:53`](../../../app/src/modules/dashboard/dashboard.service.ts#L53) | `latestRisk`    | DISTINCT ON            |
