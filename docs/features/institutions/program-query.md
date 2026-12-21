# Consulta de programas y totales

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor                           |
| ------------ | ------------------------------- |
| Casos de uso | UC-027, UC-028                  |
| Nombre       | Consulta de programas y totales |
| Dominio      | institutions                    |
| Estado       | Implementado                    |

## Objetivo

Listar programas (también como selector), ver uno y obtener totales para tarjetas resumen.

## Actores

ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT (sin resultados).

## Precondiciones

Usuario autenticado.

## Disparador

`GET /api/v1/programs`, `GET /api/v1/programs/{id}`, `GET /api/v1/program-stats`.

## Ruta feliz

1. Autenticación y rate limit ([`programs.controller.ts:55`](../../../app/src/modules/programs/programs.controller.ts#L55), [`program-stats.controller.ts:28`](../../../app/src/modules/programs/program-stats.controller.ts#L28)).
2. Zod valida query o `id`.
3. `visibleIes` calcula la IES visible ([`programs.service.ts:269`](../../../app/src/modules/programs/programs.service.ts#L269)).
4. Listado: pagina por nombre de IES, nombre e id y agrega beneficiarios ([`prisma-program.dao.ts:70`](../../../app/src/modules/programs/dao/prisma-program.dao.ts#L70)).
5. Conteo: una consulta `UNION ALL` sobre los esquemas migrados con nombre válido ([`prisma-program-beneficiary.dao.ts:23`](../../../app/src/modules/programs/dao/prisma-program-beneficiary.dao.ts#L23)).
6. Totales: programas activos e inactivos más suma de beneficiarios ([`programs.service.ts:71`](../../../app/src/modules/programs/programs.service.ts#L71)).
7. Detalle: lee el programa, comprueba alcance sobre su IES y responde ([`programs.service.ts:118`](../../../app/src/modules/programs/programs.service.ts#L118)).

## Flujos alternativos

- Operador que filtra otra IES, o STUDENT: listado vacío y totales en cero.
- IES sin esquema migrado: beneficiarios 0; nombre de esquema inválido: se ignora con advertencia en el log.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                               | Condición y origen                                                                                                            |
| ---- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 400  | Lista de mensajes de validación Zod   | Entrada que no cumple `programQuerySchema`, `programKpisQuerySchema` o `identifierSchema`                                     |
| 401  | Unauthorized                          | Sin token o sesión inválida                                                                                                   |
| 404  | Program "…" does not exist.           | Programa inexistente ([`programs.service.ts:216`](../../../app/src/modules/programs/programs.service.ts#L216))                |
| 404  | Not Found                             | Programa de otra IES o usuario STUDENT ([`scope.service.ts:42`](../../../app/src/modules/auth/services/scope.service.ts#L42)) |
| 429  | ThrottlerException: Too Many Requests | Se supera el límite de peticiones                                                                                             |

## Postcondiciones

Sin cambios de estado.

## Contrato de API

Headers: `Authorization: Bearer <token>`.

### `GET /api/v1/programs`

| Query           | Restricciones                                 |
| --------------- | --------------------------------------------- |
| `page`, `limit` | enteros; 1 y 20 por defecto, `limit` máx. 100 |
| `iesId`         | identificador 1-100                           |
| `schedule`      | `DAY`, `NIGHT`, `MIXED`, `VIRTUAL`            |
| `active`        | `true` o `false` (texto)                      |
| `search`        | 1-150, parte del nombre sin mayúsculas        |

`200`: `{ "data": [programa], "meta": {...} }`. Códigos: 200, 400, 401, 429.

### `GET /api/v1/programs/{id}`

`200`:

```json
{
  "id": "22222222-2222-4222-8222-222222222222",
  "iesId": "11111111-1111-4111-8111-111111111111",
  "ies": {
    "id": "11111111-1111-4111-8111-111111111111",
    "name": "Universidad de Ejemplo"
  },
  "name": "Ingeniería de Sistemas",
  "durationSemesters": 10,
  "schedule": "DAY",
  "active": true,
  "beneficiaryCount": 0,
  "createdAt": "2027-01-10T15:00:00.000Z",
  "updatedAt": "2027-01-10T15:00:00.000Z"
}
```

Códigos: 200, 400, 401, 404, 429.

### `GET /api/v1/program-stats`

Query opcional `iesId` (estricto).

```json
{ "total": 3, "active": 2, "inactive": 1, "linkedBeneficiaries": 14 }
```

Códigos: 200, 400, 401, 429.

## Reglas de negocio

- **BR-INS-14**: Alcance de programas: global ve todo; operador solo su IES (filtrar otra da vacío); estudiante vacío en listados y 404 en detalle ([`programs.service.ts:269`](../../../app/src/modules/programs/programs.service.ts#L269)).
- **BR-INS-15**: El conteo de beneficiarios suma las tablas `beneficiaries` de los esquemas migrados, sin filtrar por estado del beneficiario ([`prisma-program-beneficiary.dao.ts:23`](../../../app/src/modules/programs/dao/prisma-program-beneficiary.dao.ts#L23)).

## Componentes involucrados

`ProgramsController`, `ProgramStatsController`, `ProgramsService`, `PrismaProgramDao`, `PrismaProgramBeneficiaryDao`, `ScopeService`.

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: autenticación (JWT + sesión), rate limit (100 peticiones por segundo, por cuenta y por ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8), [`client-throttler.guard.ts:7`](../../../app/src/common/guards/client-throttler.guard.ts#L7)). La ruta declara `@Can.Anyone()` (basta estar autenticado). CSRF no aplica a `GET`.
- **Autorización y permiso:** `@Can.Anyone()` más alcance.
- **Roles:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT.
- **Alcance:** Global, IES propia o nada.
- **Validaciones:** Zod estricto; nombres de esquema validados antes de interpolarse en SQL.
- **Abuso:** `limit` máx. 100; el conteo recorre todos los esquemas para usuarios globales.
- **Auditoría:** No se auditan lecturas.
- **Riesgos:** El detalle lee antes de comprobar alcance y los dos 404 tienen mensajes distintos, lo que revela si un id existe (F-INS-05).

## Persistencia

`public.programs`, `public.ies`, `information_schema.tables`, `<esquema>.beneficiaries` (lectura). El listado usa `$transaction` para página y total; los conteos van aparte.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["Usuario autenticado"]
  A --> U0(["Listar programas"])
  A --> U1(["Ver programa"])
  A --> U2(["Ver totales"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor U as Usuario
  participant S as ProgramsService
  participant P as PrismaProgramDao
  participant B as BeneficiaryCountDao
  U->>S: GET /api/v1/programs
  S->>P: findPage
  S->>B: countByProgram
  S-->>U: 200 pagina
```

### Actividad

```mermaid
flowchart TD
  X["Consulta"] --> V{"IES visible"}
  V -- ninguna --> E["Vacío o ceros"]
  V -- alguna --> Q["Consultar y contar"] --> R["200"]
```

Diagrama de estados: no aplica, la funcionalidad no tiene ciclo de vida propio.

## Pruebas

**Existentes:** `programs.service.spec.ts` (alcance, filtros, conteos, totales), `programs.e2e-spec.ts`, `program.schemas.spec.ts`.

**No cubierto:** `PrismaProgramBeneficiaryDao` (SQL multi-esquema), SUPERVISOR, detalle como STUDENT.

**Recomendadas:** Integración con dos esquemas de IES.

## Trazabilidad

| Comportamiento     | Archivo                                                                                                               | Clase o función  | Evidencia              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------------- |
| Alcance            | [`programs.service.ts:269`](../../../app/src/modules/programs/programs.service.ts#L269)                               | `visibleIes`     | `NO_IES`               |
| Conteo por esquema | [`prisma-program-beneficiary.dao.ts:31`](../../../app/src/modules/programs/dao/prisma-program-beneficiary.dao.ts#L31) | `countByProgram` | `UNION ALL`            |
| Totales            | [`programs.service.ts:80`](../../../app/src/modules/programs/programs.service.ts#L80)                                 | `getKpis`        | `countByStatus` y suma |
