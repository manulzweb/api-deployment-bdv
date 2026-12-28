# Propuesta y consulta de planes de condonación

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Identificación

- Casos de uso: [UC-121](../../use-cases/condonation/UC-121-create-condonation-plan.md), [UC-122](../../use-cases/condonation/UC-122-correct-condonation-plan.md), [UC-123](../../use-cases/condonation/UC-123-list-condonation-plans.md), [UC-124](../../use-cases/condonation/UC-124-get-condonation-plan.md), [UC-125](../../use-cases/condonation/UC-125-list-plan-versions.md)
- Nombre: Propuesta y consulta de planes de condonación
- Dominio: condonation
- Estado: Implementado

## Objetivo

Crear, listar, consultar y corregir planes (fase de propuesta) y leer sus versiones enviadas a revisión.

## Actores

IES_OPERATOR y STUDENT crean y corrigen; todos los roles consultan (versiones: sin STUDENT).

## Precondiciones

Beneficiario existente en una IES con esquema migrado; periodo académico existente; actividades activas en el catálogo.

## Disparador

Alta o corrección del plan, o consulta.

## Ruta feliz

Creación:

1. `POST /condonation-plans`: CSRF, JWT, permiso.
2. Zod estricto valida el body.
3. Se resuelve la IES del beneficiario en `public.beneficiary_index` (404 si no está).
4. `ScopeService.assertStudentAccess` (404 fuera de alcance).
5. `buildContent`: fechas, periodo existente, catálogo, intensidad = suma de horas.
6. Transacción en el esquema de la IES: `pg_advisory_xact_lock(15, hashtext(beneficiaryId))`, rechazo si está condonado (causa `CONDONATION`), rechazo si solapa con plan activo.
7. Inserta plan (DRAFT) y actividades; audita `CREATE` en la misma transacción.
8. 201 con `Location` y el detalle.

Consulta: la IES del plan se busca en la vista `public.v_condonation_plans`; la lectura y la comprobación de alcance ocurren en la transacción de la IES. El listado usa la vista, ordenado por `created_at DESC, id`.

Corrección: `PATCH` es solo para IES_OPERATOR y exige DRAFT, REJECTED, RETURNED o CORRECTED, combina el contenido actual con los cambios, revalida, sustituye actividades solo si llegan y audita `UPDATE`.

## Flujos alternativos

- Sin vista consolidada (ninguna IES): lista vacía y 404 por id.
- Filtros que contradicen el alcance (otra IES u otro estudiante): 200 con lista vacía.
- `activities` ausente en PATCH: se conservan los ids.
- Un STUDENT no crea planes ni corrige sus datos generales (403).

## Flujos de excepción

| Status | Mensaje                                                                                                    | Condición                                                | Origen                                                                                                                      |
| ------ | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 400    | `endDate must be after startDate.`                                                                         | Fechas invertidas o iguales                              | [`plan-content.rules.ts:40`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L40)                    |
| 400    | `Catalog activity "<id>" does not exist or is inactive.`                                                   | Ítem inválido                                            | [`plan-content.rules.ts:56`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L56)                    |
| 400    | `The activity "<name>" needs a description.`                                                               | "Otra" sin descripción                                   | [`plan-content.rules.ts:61`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L61)                    |
| 400    | errores Zod; `Provide at least one field to update.`                                                       | Body inválido o PATCH vacío                              | transversal                                                                                                                 |
| 404    | `Beneficiary "<id>" does not exist.`                                                                       | Beneficiario desconocido                                 | [`condonation-plans.service.ts:80`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L80)   |
| 404    | `Academic period "<id>" does not exist.` (servicio de periodos)                                            | Periodo desconocido                                      | [`condonation-plans.service.ts:199`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L199) |
| 404    | `Condonation plan "<id>" does not exist.`                                                                  | Plan inexistente o fuera de alcance                      | [`plan-access.service.ts:72`](../../../app/src/modules/condonation-plans/services/plan-access.service.ts#L72)               |
| 409    | `Condonation is already closed for this beneficiary.`                                                      | Crear para un condonado                                  | [`condonation-plans.service.ts:91`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L91)   |
| 409    | `The dates overlap with the active condonation plan "<id>" (<inicio> to <fin>).`                           | Solapamiento al crear                                    | [`plan-content.rules.ts:91`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L91)                    |
| 409    | `A condonation plan in <status> cannot be edited; only DRAFT, REJECTED, RETURNED and CORRECTED plans can.` | PATCH bloqueado                                          | [`plan-status.rules.ts:77`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L77)                      |
| 401    | (guard de autenticación; puede incluir `errorCode`)                                                        | Sin JWT válido o sin sesión/usuario vigente              | transversal                                                                                                                 |
| 403    | (guard de autorización)                                                                                    | El rol no tiene ningún permiso exigido (deny-by-default) | [`require-permission.decorator.ts`](../../../app/src/common/decorators/require-permission.decorator.ts)                     |
| 403    | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)                                               | POST/PATCH sin token CSRF válido, también con Bearer     | [`csrf.ts`](../../../app/src/config/csrf.ts#L93)                                                                            |
| 429    | ThrottlerException                                                                                         | Límite global (100 peticiones/s) o el propio de la ruta  | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                                     |
| 500    | Internal server error                                                                                      | IES sin esquema migrado o error no controlado            | [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts#L55)                                        |

No hay filtro de excepciones propio: el cuerpo es el de NestJS, `{statusCode, message, error}`; en validación Zod `message` es una lista.

## Postcondiciones

Plan en DRAFT (o el mismo estado al corregir), actividades persistidas y entrada de auditoría.

## Contrato de API

Prefijo `/api/v1`. Headers: `Authorization: Bearer <jwt>`. Las peticiones que no son GET exigen además `X-CSRF-Token` (obtenido en `GET /api/v1/csrf-token`) y las cookies `csrf_client` y `csrf_token` (con prefijo `__Host-` en producción).

### POST /api/v1/condonation-plans

- Permiso: `plan:edit o plan:activities:record`. Roles: IES_OPERATOR, STUDENT.
- Path params: no tiene.
- Query: no tiene (no aplica).
- Body: JSON estricto: `beneficiaryId` (1-100) y `periodId` string 1-100; `modality` 1-100 (trim); `year` entero 2020-2100; `observations` opcional 1-5000; `durationValue` > 0 y <= 10000; `durationUnit` HOURS, DAYS, WEEKS o MONTHS; `startDate`, `endDate` `YYYY-MM-DD`; `activities` 1-20 de `{catalogItemId, description? (1-1000), committedHours (>0, <=2000, máx. 2 decimales)}`.
- Response: plan detallado: `id, iesId, beneficiaryId, periodId, modality, year, observations, durationValue, durationUnit, intensityHours, startDate, endDate, status, isLocked, reviewNotes, version, rejectionCount, trafficLight, createdById, approvedById, approvedAt, createdAt, updatedAt, activities[{id,catalogItemId,description,committedHours}], progress{completedHours,totalIntensityHours,completionPercentage}, evidenceCounts{PENDING,ACCEPTED,REJECTED}`.
- Códigos: 201, 400, 401, 403, 404, 409, 429.

```http
POST /api/v1/condonation-plans
{"beneficiaryId":"ben-ficticio-1","periodId":"per-2026-2","modality":"Servicio social","year":2026,"durationValue":12,"durationUnit":"WEEKS","startDate":"2026-08-01","endDate":"2026-11-30","activities":[{"catalogItemId":"activity-fairs","committedHours":30}]}

201 {"id":"<uuid>","status":"DRAFT","intensityHours":30,"version":1,"isLocked":false,"progress":{"completedHours":0,"totalIntensityHours":30,"completionPercentage":0}}  (abreviado)
```

### GET /api/v1/condonation-plans

- Permiso: `plan:edit o plan:approve o plan:activities:record`. Roles: IES_OPERATOR, ADMIN, SUPERVISOR, STUDENT.
- Path params: no tiene.
- Query: `page` entero >= 1 (def. 1), `limit` 1-100 (def. 20); objeto estricto; opcionales `beneficiaryId`, `iesId`, `periodId`, `status`, `year` (2020-2100).
- Body: no aplica
- Response: `{data:[resumen sin activities, progress ni evidenceCounts], meta}`
- Códigos: 200, 400, 401, 403, 429.

```http
GET /api/v1/condonation-plans?status=DRAFT&year=2026

200 {"data":[{"id":"<uuid>","status":"DRAFT"}],"meta":{"page":1,"limit":20,"total":1,"totalPages":1}}  (abreviado)
```

### GET /api/v1/condonation-plans/{id}

- Permiso: `plan:edit o plan:approve o plan:activities:record`. Roles: IES_OPERATOR, ADMIN, SUPERVISOR, STUDENT.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: no aplica
- Response: plan detallado: `id, iesId, beneficiaryId, periodId, modality, year, observations, durationValue, durationUnit, intensityHours, startDate, endDate, status, isLocked, reviewNotes, version, rejectionCount, trafficLight, createdById, approvedById, approvedAt, createdAt, updatedAt, activities[{id,catalogItemId,description,committedHours}], progress{completedHours,totalIntensityHours,completionPercentage}, evidenceCounts{PENDING,ACCEPTED,REJECTED}`.
- Códigos: 200, 400, 401, 403, 404, 429.

```http
GET /api/v1/condonation-plans/<uuid>

200 {"id":"<uuid>","status":"APPROVED","activities":[],"evidenceCounts":{"PENDING":0,"ACCEPTED":0,"REJECTED":0}}  (abreviado)
```

### PATCH /api/v1/condonation-plans/{id}

- Permiso: `plan:edit o plan:activities:record`. Roles: IES_OPERATOR, STUDENT.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: parcial estricto, al menos un campo, sin `beneficiaryId`: `periodId` string 1-100; `modality` 1-100 (trim); `year` entero 2020-2100; `observations` opcional 1-5000; `durationValue` > 0 y <= 10000; `durationUnit` HOURS, DAYS, WEEKS o MONTHS; `startDate`, `endDate` `YYYY-MM-DD`; `activities` 1-20 de `{catalogItemId, description? (1-1000), committedHours (>0, <=2000, máx. 2 decimales)}`.
- Response: plan detallado: `id, iesId, beneficiaryId, periodId, modality, year, observations, durationValue, durationUnit, intensityHours, startDate, endDate, status, isLocked, reviewNotes, version, rejectionCount, trafficLight, createdById, approvedById, approvedAt, createdAt, updatedAt, activities[{id,catalogItemId,description,committedHours}], progress{completedHours,totalIntensityHours,completionPercentage}, evidenceCounts{PENDING,ACCEPTED,REJECTED}`.
- Códigos: 200, 400, 401, 403, 404, 409, 429.

```http
PATCH /api/v1/condonation-plans/<uuid>
{"endDate":"2026-12-15"}

200 {"id":"<uuid>","endDate":"2026-12-15"}  (abreviado)
```

### GET /api/v1/condonation-plans/{id}/versions

- Permiso: `plan:edit o plan:approve`. Roles: IES_OPERATOR, ADMIN, SUPERVISOR.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: `page` entero >= 1 (def. 1), `limit` 1-100 (def. 20); objeto estricto.
- Body: no aplica
- Response: `{data:[{id,version,status,comment,content|null,submittedById,submittedAt}], meta}`; `content` es null si la foto es anterior a HU-15
- Códigos: 200, 400, 401, 403, 404, 429.

```http
GET /api/v1/condonation-plans/<uuid>/versions

200 {"data":[{"version":1,"status":"REJECTED","comment":"Ajustar fechas"}],"meta":{"page":1,"limit":20,"total":1,"totalPages":1}}  (abreviado)
```

## Reglas de negocio

- **BR-CON-02** Toda actividad del plan referencia un ítem de catálogo existente y activo y "Otra" exige descripción. [`plan-content.rules.ts:48`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L48)
- **BR-CON-03** La fecha final debe ser estrictamente posterior a la inicial. [`plan-content.rules.ts:34`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L34)
- **BR-CON-04** La intensidad total es la suma (en centésimas) de las horas comprometidas y nunca la envía el cliente. [`plan-content.rules.ts:18`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L18)
- **BR-CON-05** No puede haber solapamiento de fechas (extremos incluidos) con otro plan activo (IN_REVIEW, APPROVED, IN_PROGRESS, REPORT_SUBMITTED) del beneficiario. [`plan-content.rules.ts:80`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L80)
- **BR-CON-06** Un beneficiario condonado (causa `CONDONATION`) no puede recibir planes nuevos. [`condonation-plans.service.ts:90`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L90)
- **BR-CON-07** Solo se editan planes DRAFT o REJECTED. [`plan-status.rules.ts:75`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L75)
- **BR-CON-08** Un plan REJECTED solo lo corrige el rol IES_OPERATOR. [`condonation-plans.service.ts:143`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L143)
- **BR-CON-09** El alcance limita listas y accesos: estudiante a sus planes, operador a su IES; fuera de alcance es 404 o lista vacía. [`condonation-plans.service.ts:227`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L227)

## Componentes involucrados

`CondonationPlansController` -> `CondonationPlansService`, `PlanAccessService`, `CondonationPlanDao` (`PrismaCondonationPlanDao`), `PlanVersionDao`, `ActivityCatalogDao`, `PeriodDirectory` (`AcademicPeriodsDirectory`), `ScopeService`, `AuditLogger`, `TenantTransactionRunner`. Todos los DAO son Prisma (persistencia real).

## Seguridad

JWT + sesión; permisos por ruta; alcance por `ScopeService` leyendo la IES y el beneficiario de la base de datos; 404 fuera de alcance. Validación Zod estricta (no se aceptan `status` ni `iesId` en el body). Las consultas crudas están parametrizadas y `Prisma.raw` solo recibe nombres de columna fijos. Auditoría de CREATE/UPDATE; las lecturas no se auditan.

Riesgos:

- **F-CON-04** (security, potencial, alta): PATCH del plan comprueba el estado sin bloqueo ni compare-and-set y luego actualiza sin condición de estado; una corrección concurrente con submit/review puede modificar un plan ya enviado o aprobado y divergir de la versión congelada (carrera no reproducida). Evidencia: [`condonation-plans.service.ts:142`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L142), [`prisma-condonation-plan.dao.ts:174`](../../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts#L174). Recomendación: Actualizar con where status in (DRAFT, REJECTED) o bloquear la fila (FOR UPDATE); hacer lo mismo en submit antes de fotografiar.
- **F-CON-11** (technical, confirmado, baja): La subida sin planId se acepta para beneficiarios condonados (el OpenAPI declara 409) y ni planes ni evidencias miran otros estados del beneficiario (retirado, pérdida del beneficio). Evidencia: [`prisma-evidence.dao.ts:69`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L69), [`condonation-plans.service.ts:90`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L90). Recomendación: Comprobar el estado del beneficiario en todas las rutas de escritura.
- **F-CON-16** (technical, confirmado, baja): PATCH no permite borrar observations, revalida las actividades existentes contra el catálogo (una desactivada bloquea toda corrección) y year/periodId no se contrastan con las fechas. Evidencia: [`condonation-plans.service.ts:150`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L150), [`create-plan.schema.ts:35`](../../../app/src/modules/condonation-plans/schemas/create-plan.schema.ts#L35). Recomendación: Aceptar null y validar solo actividades nuevas.

## Persistencia

Esquema por IES: `condonation_plans`, `plan_activities`, `condonation_plan_versions`; lecturas de `activity_executions` y `evidences` para totales; `public.v_condonation_plans`, `public.beneficiary_index`, `public.activity_catalog`. CHECK de fechas (`end >= start`), duración > 0, aprobación y semáforo. Concurrencia: lock asesor por beneficiario solo en creación y envío; PATCH no lo usa (F-CON-04).

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  O["IES_OPERATOR o STUDENT"] --> A(("UC-121 Crear"))
  O --> B(("UC-122 Corregir"))
  R["Todos los roles"] --> C(("UC-123 Listar"))
  R --> D(("UC-124 Detalle"))
  S["ADMIN, SUPERVISOR, IES_OPERATOR"] --> E(("UC-125 Versiones"))
```

### Secuencia (crear)

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant S as PlansService
  participant D as PostgreSQL
  C->>A: POST condonation-plans
  A->>A: CSRF, JWT, permiso, Zod
  A->>S: create
  S->>D: IES del beneficiario
  S->>S: alcance, fechas, periodo, catalogo
  S->>D: BEGIN y lock asesor
  S->>D: condonado y solapamiento
  S->>D: insert plan, actividades y auditoria
  D-->>S: COMMIT
  A-->>C: 201 con Location
```

### Actividad (corregir)

```mermaid
flowchart TD
  A["PATCH"] --> B{"Plan en alcance"}
  B -- no --> X["404"]
  B -- sí --> C{"DRAFT o REJECTED"}
  C -- no --> Y["409"]
  C -- sí --> D{"REJECTED y rol distinto de IES_OPERATOR"}
  D -- sí --> Z["403"]
  D -- no --> E{"Contenido válido"}
  E -- no --> W["400 o 404"]
  E -- sí --> F["Actualizar y auditar"] --> G["200"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> IN_REVIEW
  IN_REVIEW --> REJECTED
  REJECTED --> IN_REVIEW
  IN_REVIEW --> APPROVED
```

## Pruebas

Existentes: `condonation-plans.spec.ts` (crear, alcance, solapamiento, corrección, listas; DAOs en memoria), `plan-content.rules.spec.ts`, `plan-input.schema.spec.ts`, `condonation-plan.mapper.spec.ts`, `condonation-plans.e2e-spec.ts` (HTTP, permisos, alcance), `condonation-plans.integration-spec.ts` (Postgres real, lock y solapamiento).
No cubierto: PATCH concurrente con submit, beneficiario retirado.
Recomendados: ver `testgaps` de este dominio; en particular la carrera de F-CON-04.

## Trazabilidad

| Comportamiento        | Archivo                                                                                                                     | Clase o función                  | Evidencia |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | --------- |
| Creación              | [`condonation-plans.service.ts:74`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L74)   | `CondonationPlansService.create` | línea 74  |
| Listado con alcance   | [`condonation-plans.service.ts:227`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L227) | `restrictToScope`                | línea 227 |
| Corrección            | [`condonation-plans.service.ts:136`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L136) | `CondonationPlansService.update` | línea 136 |
| Versiones             | [`condonation-plans.service.ts:178`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L178) | `findVersions`                   | línea 178 |
| Acceso por id         | [`plan-access.service.ts:31`](../../../app/src/modules/condonation-plans/services/plan-access.service.ts#L31)               | `PlanAccessService.withPlan`     | línea 31  |
| Lock por beneficiario | [`prisma-condonation-plan.dao.ts:117`](../../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts#L117)  | `lockBeneficiary`                | línea 117 |
