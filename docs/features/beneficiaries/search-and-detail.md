# Consulta de beneficiarios (lista y detalle)

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

## Identificación

- Casos de uso: [UC-041](../../use-cases/beneficiaries/UC-041-list-beneficiaries.md), [UC-042](../../use-cases/beneficiaries/UC-042-get-beneficiary.md)
- Dominio: beneficiaries · Estado: **Implementado**

## Objetivo

Listar de forma paginada, filtrar, ordenar y ver el detalle de los beneficiarios del alcance.

## Actores

`ADMIN`, `SUPERVISOR` (global), `IES_OPERATOR` (su IES). Permiso `students:view`. `STUDENT` no lo tiene (403).

## Precondiciones

Sesión válida.

## Disparador

`GET /api/v1/beneficiaries` o `GET /api/v1/beneficiaries/{id}`.

## Ruta feliz

1. Seguridad común; validación estricta del query o del `id`.
2. Lista: `restrictToScope` cruza los filtros con el alcance ([`beneficiaries.service.ts:364-373`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L364)).
3. Si `public.v_beneficiaries` no existe, página vacía ([`prisma-beneficiary.dao.ts:176-179`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L176)).
4. Consulta parametrizada de filas y de total sobre la vista consolidada ([`prisma-beneficiary.dao.ts:181-195`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L181)); cada fila se valida con Zod.
5. Responde `200` con `data` y `meta`.
6. Detalle: se localiza la IES en `beneficiary_index`, se lee del esquema y se comprueba el alcance ([`prisma-beneficiary.dao.ts:107-115`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L107), [`beneficiaries.service.ts:431-461`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L431)).

## Flujos alternativos

- Operador que filtra por otra IES, o alcance de estudiante: página vacía sin consultar ([`beneficiaries.service.ts:369-371`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L369)).
- Usuario global con `iesId` inexistente: página vacía, no 404.
- `status=WITHDRAWN` o `BENEFIT_LOST` devuelve **ambos**; `GRADUATED` o `CONDONED` devuelve **ambos** ([`prisma-beneficiary.dao.ts:333-339`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L333)).
- `inactiveOnly=true` excluye `ACTIVE`; `direction` sin `sortBy` no tiene efecto ([`prisma-beneficiary.dao.ts:305-315`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L305)).

## Flujos de excepción

| HTTP      | Mensaje                              | Condición                                             | Origen                                                                                                                                                                                                                              |
| --------- | ------------------------------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400       | arreglo de errores                   | query desconocido o fuera de rango; `id` con espacios | [`beneficiary-query.schema.ts:12-33`](../../../app/src/modules/beneficiaries/schemas/beneficiary-query.schema.ts#L12), [`beneficiary-id.schema.ts:3-8`](../../../app/src/modules/beneficiaries/schemas/beneficiary-id.schema.ts#L3) |
| 401 / 403 | —                                    | sin sesión / sin `students:view`                      | [`beneficiaries.controller.ts:89`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts#L89), [`beneficiaries.controller.ts:164`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts#L164)            |
| 404       | `Beneficiary "<id>" does not exist.` | id inexistente                                        | [`beneficiaries.service.ts:455-457`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L455)                                                                                                                          |
| 404       | `Not Found`                          | beneficiario de otra IES                              | [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts)                                                                                                                                                       |

La diferencia de mensajes entre los dos 404 se recoge en F-BEN-002.

## Postcondiciones

Sin cambios. Las lecturas no se auditan.

## Contrato de API

### GET /api/v1/beneficiaries

Cabecera `Authorization: Bearer <token>`. Sin cuerpo. Query (objeto estricto, [`beneficiary-query.schema.ts:12-33`](../../../app/src/modules/beneficiaries/schemas/beneficiary-query.schema.ts#L12)):

| Parámetro            | Restricciones                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| `search`             | recortado, 1–150; busca literal (sin comodines) en nombre, documento y correo, sin distinguir mayúsculas |
| `iesId`, `programId` | string no vacío                                                                                          |
| `status`             | los siete estados (con la agrupación descrita)                                                           |
| `sex`                | `FEMALE`, `MALE`, `OTHER`, `NOT_REPORTED`                                                                |
| `cohortYear`         | entero 1900–9999                                                                                         |
| `inactiveOnly`       | solo el literal `true`                                                                                   |
| `sortBy`             | `institution`, `program`, `semester`, `cohortYear`; por defecto `full_name, id`                          |
| `direction`          | `asc` (defecto) o `desc`                                                                                 |
| `page`               | entero 1–100000, defecto 1                                                                               |
| `limit`              | entero 1–100, defecto 20                                                                                 |

Respuesta `200`: `{data: Beneficiary[], meta: {page, limit, total, totalPages, hasNext, hasPrev}}`. Códigos: 200, 400, 401, 403, 429.

`GET /api/v1/beneficiaries?status=ACTIVE&page=1&limit=20`

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0,
    "hasNext": false,
    "hasPrev": false
  }
}
```

### GET /api/v1/beneficiaries/{id}

`id`: string no vacío sin espacios laterales. Respuesta `200`: objeto beneficiario (ver [registro](registration.md#post-apiv1beneficiaries)). Códigos: 200, 400, 401, 403, 404, 429.
`GET /api/v1/beneficiaries/b-demo` devuelve `{"id":"b-demo","status":"ACTIVE", "...":"resto de campos"}`.

## Reglas de negocio

| ID         | Regla                                                          | Código                                                                                                                                                                                                                             |
| ---------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-BEN-011 | Los filtros del cliente solo pueden reducir el alcance         | [`beneficiaries.service.ts:364-373`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L364)                                                                                                                         |
| BR-BEN-012 | Agrupación de estados en el filtro                             | [`prisma-beneficiary.dao.ts:333-339`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L333)                                                                                                                   |
| BR-BEN-013 | Búsqueda literal y orden estable con desempate por nombre e id | [`prisma-beneficiary.dao.ts:356-359`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L356), [`prisma-beneficiary.dao.ts:305-315`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L305) |
| BR-BEN-014 | Fuera del alcance responde 404                                 | [`beneficiaries.service.ts:450-461`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L450)                                                                                                                         |

## Componentes involucrados

[`beneficiaries.controller.ts`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts), [`beneficiaries.service.ts`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts), [`prisma-beneficiary.dao.ts`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts), [`beneficiary.mapper.ts`](../../../app/src/modules/beneficiaries/mapper/beneficiary.mapper.ts), [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts).

## Seguridad

Cadena común a las rutas del dominio: middleware CSRF (cabecera `X-CSRF-Token` más cookies, obligatorio en `POST`/`PATCH`, [`csrf.ts:34-64`](../../../app/src/config/csrf.ts#L34); las únicas exenciones son health y rutas de auth, [`app.setup.ts`](../../../app/src/app.setup.ts)) → autenticación Bearer con sesión → límite de tasa de 100 peticiones por segundo por usuario o IP ([`throttle.ts:7`](../../../app/src/config/throttle.ts#L7)) → permiso (`@RequirePermission`, denegación por defecto) → validación Zod (`StandardSchemaValidationPipe`, [`app.setup.ts`](../../../app/src/app.setup.ts)) → alcance (`ScopeService`, [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts)) en el servicio.
Alcance por [`access.policy.ts:36-58`](../../../app/src/common/guards/access.policy.ts#L36). El SQL usa parámetros; las columnas de orden salen de un mapa fijo. La respuesta incluye datos personales completos.

## Persistencia

Lee `public.v_beneficiaries` (unión de todos los esquemas), `public.ies`, `public.programs` (orden), `public.beneficiary_index` y `<ies>.beneficiaries`. Sin transacción común entre filas y total: pueden diferir bajo escrituras concurrentes. La búsqueda `ILIKE '%...%'` no tiene índice específico.

## Diagramas

```mermaid
flowchart LR
  A["ADMIN"] --> L(["UC-041 Listar"])
  S["SUPERVISOR"] --> L
  O["IES_OPERATOR"] --> L
  A --> D(["UC-042 Ver detalle"])
  S --> D
  O --> D
```

```mermaid
sequenceDiagram
  actor U as Usuario
  participant S as BeneficiariesService
  participant DB as PostgreSQL
  U->>S: GET /beneficiaries
  S->>S: restrictToScope
  S->>DB: filas y total de v_beneficiaries
  DB-->>S: resultados
  S-->>U: 200 data y meta
```

```mermaid
flowchart TD
  A["Query validado"] --> B{"Alcance compatible?"}
  B -- no --> V["Página vacía"]
  B -- sí --> C{"Existe la vista?"}
  C -- no --> V
  C -- sí --> Q["Consultar y paginar"]
```

## Pruebas

- Existentes: `beneficiaries.service.spec.ts` (alcance, páginas), `beneficiary-query.schema.spec.ts`, `beneficiaries.e2e-spec.ts`, `beneficiaries.integration-spec.ts` (filtros, agrupaciones, comodines, orden con `inactiveOnly`), `beneficiaries.controller.spec.ts` (detalle).
- No cubiertos: el orden resultante de cada `sortBy` con varias filas; el DAO en memoria ignora `sex`, `inactiveOnly`, `sortBy` y la agrupación de estados.
- Recomendados: aserciones de orden en integración; e2e de la diferencia de mensajes 404.

## Trazabilidad

| Comportamiento      | Archivo                                                                                                          | Clase o función      | Evidencia     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------- | ------------- |
| Alcance de la lista | [`beneficiaries.service.ts:135-147`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L135)       | `findAll`            | unitaria      |
| Filtros y orden     | [`prisma-beneficiary.dao.ts:305-354`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L305) | `toWhere`, `orderBy` | integración   |
| Detalle             | [`beneficiaries.service.ts:149-151`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L149)       | `findOne`            | unitaria, e2e |
