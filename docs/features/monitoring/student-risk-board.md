# Semáforo de estudiantes

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-158](../../use-cases/monitoring/UC-158-view-student-risk-board.md)
- Nombre: Semáforo de estudiantes
- Dominio: monitoring (risk)
- Estado: Implementado

## Objetivo

Listar estudiantes activos con su semáforo para priorizar el acompañamiento.

## Actores

ADMIN, SUPERVISOR, IES_OPERATOR.

## Precondiciones

Vistas consolidadas existentes; sin ellas responde lista vacía.

## Disparador

`GET /api/v1/dashboard/students`.

## Ruta feliz

1. JWT y permiso `students:view`.
2. Query estricta.
3. El alcance fija `iesId` al operador; uno ajeno es 404 ([`risk-overview.service.ts:80`](../../../app/src/modules/risk/services/risk-overview.service.ts#L80)).
4. SQL sobre `v_beneficiaries` `ACTIVE` y la última evaluación por dimensión ([`prisma-risk-overview.dao.ts:125`](../../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts#L125)).
5. Ordena por riesgo, nombre e id, pagina y responde.

## Flujos alternativos

- `periodId` limita las evaluaciones consideradas, no los estudiantes (quien no tenga queda `NO_DATA`).
- `programId` o `periodId` inexistentes no dan 404: lista vacía o todo `NO_DATA`.

## Flujos de excepción

Comunes a todos los endpoints de este documento ([`app.setup.ts:47`](../../../app/src/app.setup.ts#L47), prefijo `/api/v1`):

| HTTP | Condición                                                 | Mensaje / formato           | Origen                                                                                                         |
| ---- | --------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 401  | Sin JWT válido, sesión o usuario inexistente              | formato por defecto de Nest | [`auth.module.ts:54`](../../../app/src/modules/auth/auth.module.ts#L54)                                        |
| 403  | El rol no tiene el permiso (deny-by-default)              | formato por defecto de Nest | [`require-permission.decorator.ts:24`](../../../app/src/common/decorators/require-permission.decorator.ts#L24) |
| 400  | Zod rechaza parámetro, query o cuerpo (objetos estrictos) | formato por defecto de Nest | [`app.setup.ts:55`](../../../app/src/app.setup.ts#L55)                                                         |
| 429  | Más de 100 peticiones por segundo por usuario o IP        | formato del throttler       | [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)                                                      |
| 404  | Operador pide otra IES                                    | `Not Found`                 | [`risk-overview.service.ts:86`](../../../app/src/modules/risk/services/risk-overview.service.ts#L86)           |

## Postcondiciones

Solo lectura.

## Contrato de API

Headers: `Authorization: Bearer <access-token>`.

### GET students

`GET /api/v1/dashboard/students` · `students:view` · query: `page`, `limit` (1-100), `iesId?`, `programId?`, `periodId?`, `level?` (`NO_DATA|MINIMAL|LOW|MODERATE|HIGH`). 200, 400, 401, 403, 404, 429.

```json
{
  "data": [
    {
      "beneficiaryId": "ben-demo",
      "studentName": "Estudiante Ficticio",
      "iesId": "ies-demo",
      "iesName": "IES Demo",
      "programId": "prog-demo",
      "currentSemester": 2,
      "level": "HIGH",
      "trend": "WORSENING",
      "dimensions": { "ACADEMIC": "HIGH", "OVERALL": "HIGH" }
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

## Reglas de negocio

| ID         | Regla                                                                                                                                                         | Código                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| BR-MON-047 | Solo beneficiarios `ACTIVE`; nivel y tendencia de la última evaluación por dimensión (por inicio de periodo y fecha de cálculo); sin evaluación es `NO_DATA`. | [`prisma-risk-overview.dao.ts:125`](../../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts#L125) |
| BR-MON-048 | Orden: `HIGH`, `MODERATE`, `LOW`, `MINIMAL`, `NO_DATA`, luego nombre.                                                                                         | [`prisma-risk-overview.dao.ts:159`](../../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts#L159) |

## Componentes involucrados

[`risk-overview.controller.ts:124`](../../../app/src/modules/risk/controllers/risk-overview.controller.ts#L124), [`risk-overview.service.ts:33`](../../../app/src/modules/risk/services/risk-overview.service.ts#L33), [`prisma-risk-overview.dao.ts:125`](../../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts#L125).

## Seguridad

JWT, permiso y alcance. Expone niveles de bienestar (no valores) a SUPERVISOR. No se audita.

## Persistencia

`public.v_beneficiaries`, `v_risk_assessments`, `academic_periods`, `ies`. Solo lectura; lista y total son consultas separadas.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["ADMIN"])
  A1(["SUPERVISOR"])
  A2(["IES_OPERATOR"])
  UC158["UC-158 Ver el semáforo de estudiantes"]
  A0 --> UC158
  A1 --> UC158
  A2 --> UC158
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  actor U as Usuario
  participant C as RiskOverviewController
  participant S as RiskOverviewService
  participant D as PrismaRiskOverviewDao
  U->>C: GET students
  C->>S: students
  S->>S: scoped
  S->>D: students
  D-->>U: pagina
```

### Actividad

```mermaid
flowchart TD
  A["GET dashboard/students"] --> B{"Alcance válido?"}
  B -- "No" --> N["404"]
  B --> C{"Hay vistas?"}
  C -- "No" --> E["Lista vacía"]
  C --> D["Consultar, ordenar y paginar"]
```

### Estados

No aplica: la funcionalidad no tiene ciclo de vida propio.

## Pruebas

Existentes: [`risk-overview.e2e-spec.ts:80`](../../../app/test/risk-overview.e2e-spec.ts#L80) (alcance y filtros, DAO en memoria).

No cubierto contra SQL real: orden por riesgo, filtro `periodId`/`programId`, selección de la última evaluación.

## Trazabilidad

| Comportamiento | Archivo                                                                                                 | Clase o función | Evidencia |
| -------------- | ------------------------------------------------------------------------------------------------------- | --------------- | --------- |
| Alcance        | [`risk-overview.service.ts:80`](../../../app/src/modules/risk/services/risk-overview.service.ts#L80)    | `scoped`        | e2e       |
| Consulta       | [`prisma-risk-overview.dao.ts:125`](../../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts#L125) | `students`      | SQL       |
