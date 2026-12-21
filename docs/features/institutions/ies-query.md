# Consulta de IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor           |
| ------------ | --------------- |
| Casos de uso | UC-021          |
| Nombre       | Consulta de IES |
| Dominio      | institutions    |
| Estado       | Implementado    |

## Objetivo

Listar y obtener IES dentro del alcance del usuario.

## Actores

ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT (sin resultados).

## Precondiciones

Usuario autenticado.

## Disparador

`GET /api/v1/ies` o `GET /api/v1/ies/{id}`.

## Ruta feliz

1. Autenticación y rate limit; la ruta admite cualquier autenticado ([`ies.controller.ts:72`](../../../app/src/modules/ies/ies.controller.ts#L72)).
2. Zod valida query (`iesQuerySchema`) o `id` (`identifierSchema`).
3. Listado: `scopeFilter` añade el `id` de la IES del operador ([`ies.service.ts:242`](../../../app/src/modules/ies/ies.service.ts#L242)).
4. `PrismaIesDao.findAll` filtra por `status` y `search` (nombre o NIT, sin mayúsculas), ordena por nombre e id y pagina ([`prisma-ies.dao.ts:57`](../../../app/src/modules/ies/dao/prisma-ies.dao.ts#L57)).
5. Detalle: `ScopeService.assertIesAccess` antes de leer ([`ies.service.ts:87`](../../../app/src/modules/ies/ies.service.ts#L87)).
6. Responde `200` (página `{data, meta}` o una IES).

## Flujos alternativos

- STUDENT en listado: página vacía sin consultar la base.
- Operador con filtros que no coinciden con su IES: página vacía.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                               | Condición y origen                                                                                             |
| ---- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 400  | Lista de mensajes de validación Zod   | Entrada que no cumple `iesQuerySchema` (query desconocida incluida) o `identifierSchema`                       |
| 401  | Unauthorized                          | Sin token o sesión inválida                                                                                    |
| 404  | Not Found                             | IES fuera del alcance ([`scope.service.ts:34`](../../../app/src/modules/auth/services/scope.service.ts#L34))   |
| 404  | IES "…" does not exist.               | IES inexistente para usuario global ([`ies.service.ts:163`](../../../app/src/modules/ies/ies.service.ts#L163)) |
| 429  | ThrottlerException: Too Many Requests | Se supera el límite de peticiones                                                                              |

## Postcondiciones

Sin cambios de estado.

## Contrato de API

### `GET /api/v1/ies`

Headers: `Authorization: Bearer <token>`. Sin cuerpo ni path params.

| Query    | Restricciones                 | Default    |
| -------- | ----------------------------- | ---------- |
| `page`   | entero >= 1                   | 1          |
| `limit`  | entero 1-100                  | 20         |
| `status` | `DRAFT`, `ACTIVE`, `INACTIVE` | sin filtro |
| `search` | string, trim, 1-150           | sin filtro |

Ejemplo `GET /api/v1/ies?status=ACTIVE&search=ejemplo`. Respuesta `200`:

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

Cada elemento de `data` tiene la forma del detalle. Códigos: 200, 400, 401, 429.

### `GET /api/v1/ies/{id}`

Path `id`: string 1-100 sin espacios alrededor. Respuesta `200`:

```json
{
  "id": "11111111-1111-4111-8111-111111111111",
  "name": "Universidad de Ejemplo",
  "taxId": "900000000-1",
  "contactInfo": {
    "contactName": "Persona Ficticia",
    "email": "contacto@example.com",
    "phone": "3000000000"
  },
  "status": "DRAFT",
  "delegatesGradingModel": false,
  "createdAt": "2027-01-10T15:00:00.000Z",
  "updatedAt": "2027-01-10T15:00:00.000Z"
}
```

Códigos: 200, 400, 401, 404, 429.

## Reglas de negocio

- **BR-INS-08**: Alcance de IES: ADMIN y SUPERVISOR ven todas, IES_OPERATOR solo la suya, STUDENT ninguna (lista vacía o 404) ([`ies.service.ts:242`](../../../app/src/modules/ies/ies.service.ts#L242)).

## Componentes involucrados

`IesController`, `IesService`, `ScopeService`, `AccessPolicy` ([`access.policy.ts:32`](../../../app/src/common/guards/access.policy.ts#L32)), `PrismaIesDao`, `IesMapper`.

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: autenticación (JWT + sesión), rate limit (100 peticiones por segundo, por cuenta y por ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8), [`client-throttler.guard.ts:7`](../../../app/src/common/guards/client-throttler.guard.ts#L7)). La ruta declara `@Can.Anyone()` (basta estar autenticado). CSRF no aplica a `GET`.
- **Autorización y permiso:** `@Can.Anyone()`; el control es el alcance.
- **Roles:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT.
- **Alcance:** ADMIN y SUPERVISOR: global ([`authenticated-user.service.ts:89`](../../../app/src/modules/auth/services/authenticated-user.service.ts#L89)); IES_OPERATOR: su IES; STUDENT: ninguna.
- **Validaciones:** Zod estricto en query.
- **Abuso:** `limit` máximo 100 y rate limit global.
- **Auditoría:** No se auditan lecturas.
- **Riesgos:** Sin riesgos específicos: el detalle comprueba alcance antes de leer y responde 404.

## Persistencia

Lectura de `public.ies` (`findMany` y `count` en paralelo, sin transacción).

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["Usuario autenticado"]
  A --> U0(["Listar IES"])
  A --> U1(["Ver detalle de IES"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor U as Usuario
  participant C as IesController
  participant S as IesService
  participant DB as PostgreSQL
  U->>C: GET /api/v1/ies
  C->>S: findAll(query, user)
  S->>S: scopeFilter
  S->>DB: findMany y count
  C-->>U: 200 pagina
```

### Actividad

```mermaid
flowchart TD
  X["GET /ies"] --> R{"Alcance"}
  R -- STUDENT --> V["Página vacía"]
  R -- IES --> O["Filtrar por su IES"] --> Q["Consultar"]
  R -- GLOBAL --> Q
```

Diagrama de estados: no aplica, la funcionalidad no tiene ciclo de vida propio.

## Pruebas

**Existentes:** `ies.service.spec.ts` (alcance del operador, filtros, 404), `ies.e2e-spec.ts` (operador ve solo la suya, 404 en otra, 400 en `status`), `operator-isolation.e2e-spec.ts` (el alcance se lee de la base con el mismo token), `ies.mapper.spec.ts`, `prisma-ies.dao.spec.ts` (`toIes`).

**No cubierto:** Lectura por STUDENT y SUPERVISOR; paginación y orden del DAO Prisma.

**Recomendadas:** e2e con SUPERVISOR y STUDENT.

## Trazabilidad

| Comportamiento       | Archivo                                                                          | Clase o función        | Evidencia            |
| -------------------- | -------------------------------------------------------------------------------- | ---------------------- | -------------------- |
| Alcance en listado   | [`ies.service.ts:242`](../../../app/src/modules/ies/ies.service.ts#L242)         | `scopeFilter`          | GLOBAL, IES, STUDENT |
| 404 fuera de alcance | [`ies.service.ts:87`](../../../app/src/modules/ies/ies.service.ts#L87)           | `IesService.findOne`   | `assertIesAccess`    |
| Filtro y orden       | [`prisma-ies.dao.ts:57`](../../../app/src/modules/ies/dao/prisma-ies.dao.ts#L57) | `PrismaIesDao.findAll` | `orderBy name, id`   |
