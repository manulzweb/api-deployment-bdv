# Catálogo de actividades de condonación

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Identificación

- Casos de uso: [UC-120](../../use-cases/condonation/UC-120-list-activity-catalog.md)
- Nombre: Catálogo de actividades de condonación
- Dominio: condonation
- Estado: Implementado

## Objetivo

Ofrecer las actividades que un plan puede comprometer. El catálogo es compartido por todas las IES (`public.activity_catalog`). No hay API para administrarlo: se carga por migración/seed (la administración está **No implementada**).

## Actores

ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT.

## Precondiciones

Usuario autenticado con alguno de los permisos de planes.

## Disparador

Formulario de creación o corrección de un plan.

## Ruta feliz

1. `GET /condonation-plans/activity-catalog` (el controlador se registra antes que el de planes para que no lo capture `:id`).
2. Guard: JWT, sesión y permiso.
3. Zod valida la paginación.
4. El DAO Prisma lee los ítems `active=true` ordenados por `isOther`, `name`, `id` y cuenta el total.
5. Responde `{data:[{id,name,isOther}], meta}` (200); `active` no se expone.

## Flujos alternativos

Página fuera de rango: `data` vacío con `meta` correcto.

## Flujos de excepción

| Status | Mensaje                                             | Condición                                                | Origen                                                                                                  |
| ------ | --------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 400    | errores Zod                                         | Paginación inválida o query desconocida                  | transversal                                                                                             |
| 401    | (guard de autenticación; puede incluir `errorCode`) | Sin JWT válido o sin sesión/usuario vigente              | transversal                                                                                             |
| 403    | (guard de autorización)                             | El rol no tiene ningún permiso exigido (deny-by-default) | [`require-permission.decorator.ts`](../../../app/src/common/decorators/require-permission.decorator.ts) |
| 429    | ThrottlerException                                  | Límite global (100 peticiones/s) o el propio de la ruta  | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                 |
| 500    | Internal server error                               | IES sin esquema migrado o error no controlado            | [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts#L55)                    |

No hay filtro de excepciones propio: el cuerpo es el de NestJS, `{statusCode, message, error}`; en validación Zod `message` es una lista.

## Postcondiciones

Sin cambios de estado.

## Contrato de API

Prefijo `/api/v1`. Headers: `Authorization: Bearer <jwt>`. Las peticiones que no son GET exigen además `X-CSRF-Token` (obtenido en `GET /api/v1/csrf-token`) y las cookies `csrf_client` y `csrf_token` (con prefijo `__Host-` en producción).

### GET /api/v1/condonation-plans/activity-catalog

- Permiso: `plan:edit o plan:approve o plan:activities:record`. Roles: IES_OPERATOR, ADMIN, SUPERVISOR, STUDENT.
- Path params: no tiene.
- Query: `page` entero >= 1 (def. 1), `limit` 1-100 (def. 20); objeto estricto.
- Body: no aplica
- Response: `{data:[{id,name,isOther}], meta}`
- Códigos: 200, 400, 401, 403, 429.

```http
GET /api/v1/condonation-plans/activity-catalog?limit=2

200 {"data":[{"id":"activity-fairs","name":"Ferias","isOther":false}],"meta":{"page":1,"limit":2,"total":7,"totalPages":4}}
```

## Reglas de negocio

- **BR-CON-01** El catálogo solo lista actividades activas, ordenadas por nombre y con "Otra" al final. [`prisma-activity-catalog.dao.ts:26`](../../../app/src/modules/condonation-plans/dao/prisma-activity-catalog.dao.ts#L26)

## Componentes involucrados

`ActivityCatalogController`, `ActivityCatalogService`, `ActivityCatalogDao` -> `PrismaActivityCatalogDao`, `CondonationPlanMapper`.

## Seguridad

Autenticación JWT + sesión; permiso cualquiera de `plan:edit`, `plan:approve`, `plan:activities:record` (los cuatro roles). Sin alcance por registro (catálogo global). Sin auditoría. Rate limit global.

Riesgos:

- Sin hallazgos específicos.

## Persistencia

Lectura de `public.activity_catalog` (nombre único). Sin transacción. La migración `20261221160000_activity_catalog` carga siete actividades.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["Usuario con permiso de planes"] --> U(("UC-120 Listar catálogo"))
```

### Secuencia

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant D as PostgreSQL
  C->>A: GET activity-catalog
  A->>A: JWT, permiso, Zod
  A->>D: findMany activos y count
  D-->>A: filas
  A-->>C: 200 pagina
```

### Actividad

```mermaid
flowchart TD
  A["Petición"] --> B{"Permiso y query válidos"}
  B -- no --> E["401, 403 o 400"]
  B -- sí --> C["Leer activos ordenados"] --> D["200"]
```

## Pruebas

Existentes: `condonation-plans.e2e-spec.ts` (orden y acceso de los cuatro roles, DAO en memoria), `condonation-plans.integration-spec.ts` (DAO Prisma, "Otra" al final). No cubierto: paginación de varias páginas.

## Trazabilidad

| Comportamiento              | Archivo                                                                                                                  | Clase o función                        | Evidencia |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | --------- |
| Solo activos, Otra al final | [`prisma-activity-catalog.dao.ts:26`](../../../app/src/modules/condonation-plans/dao/prisma-activity-catalog.dao.ts#L26) | `PrismaActivityCatalogDao.findActive`  | línea 26  |
| Ruta y permisos             | [`activity-catalog.controller.ts:28`](../../../app/src/modules/condonation-plans/activity-catalog.controller.ts#L28)     | `ActivityCatalogController.findActive` | línea 28  |
