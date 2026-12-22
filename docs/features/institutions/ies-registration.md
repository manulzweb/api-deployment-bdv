# Registro de IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor           |
| ------------ | --------------- |
| Casos de uso | UC-020          |
| Nombre       | Registro de IES |
| Dominio      | institutions    |
| Estado       | Implementado    |

## Objetivo

Dar de alta una institución de educación superior (IES) en estado `DRAFT`, reservar su carpeta de archivos y el nombre de su esquema PostgreSQL.

## Actores

ADMIN.

## Precondiciones

- Sesión ADMIN activa.
- El NIT no está registrado y su carpeta no contiene archivos.

## Disparador

`POST /api/v1/ies`.

## Ruta feliz

1. El cliente envía `POST /api/v1/ies`.
2. Seguridad: CSRF, autenticación, rate limit y permiso `ies:configure` ([`ies.controller.ts:53`](../../../app/src/modules/ies/ies.controller.ts#L53)).
3. `createIesSchema` valida y normaliza el cuerpo ([`create-ies.schema.ts:12`](../../../app/src/modules/ies/schemas/create-ies.schema.ts#L12)).
4. `IesService.create` abre una transacción ([`ies.service.ts:46`](../../../app/src/modules/ies/ies.service.ts#L46)) y comprueba el NIT sin distinguir mayúsculas.
5. `PrismaIesDao.create` guarda `taxId` en mayúsculas, `status=DRAFT` y un `schemaName` `ies_<slug>_<6 hex>` ([`prisma-ies.dao.ts:25`](../../../app/src/modules/ies/dao/prisma-ies.dao.ts#L25), [`ies-schema-name.ts:2`](../../../app/src/modules/ies/rules/ies-schema-name.ts#L2)).
6. Se registra auditoría `CREATE` en la misma transacción.
7. Se crea la carpeta del NIT, último paso de la transacción ([`ies.service.ts:69`](../../../app/src/modules/ies/ies.service.ts#L69)).
8. Responde `201` con la IES y cabecera `Location` ([`app.setup.ts:58`](../../../app/src/app.setup.ts#L58)).
9. Fuera de la petición, `watch-tenants` crea y migra el esquema de la IES ([`watch-tenants.ts`](../../../app/scripts/watch-tenants.ts)); la API no ejecuta DDL.

## Flujos alternativos

- `contactInfo` omitido: se guarda `null`.
- `delegatesGradingModel` omitido: queda `false` (default de base de datos).
- Hasta que corra el migrador, las operaciones sobre datos de la IES fallan con `IesSchemaNotFoundError` en otros módulos.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                                                              | Condición y origen                                                                                                                                                                                     |
| ---- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 400  | Lista de mensajes de validación Zod                                  | Entrada que no cumple `createIesSchema`                                                                                                                                                                |
| 401  | Unauthorized                                                         | Sin token o sesión inválida                                                                                                                                                                            |
| 403  | Forbidden                                                            | El rol no tiene el permiso ([`ies.controller.ts:54`](../../../app/src/modules/ies/ies.controller.ts#L54))                                                                                              |
| 403  | Invalid or missing CSRF token (`code: INVALID_CSRF_TOKEN`)           | Escritura sin token CSRF válido ([`csrf.ts:101`](../../../app/src/config/csrf.ts#L101))                                                                                                                |
| 409  | An IES with tax id "…" is already registered.                        | NIT repetido ([`ies.service.ts:174`](../../../app/src/modules/ies/ies.service.ts#L174)) o violación de índice único ([`prisma-ies.dao.ts:26`](../../../app/src/modules/ies/dao/prisma-ies.dao.ts#L26)) |
| 409  | The storage folder of tax id "…" already holds files of another IES. | Carpeta del NIT con archivos ([`ies.service.ts:207`](../../../app/src/modules/ies/ies.service.ts#L207))                                                                                                |
| 409  | Tax id "…" cannot name the storage folder of the IES.                | Defensa interna; la validación de entrada ya lo impide ([`ies.service.ts:202`](../../../app/src/modules/ies/ies.service.ts#L202))                                                                      |
| 429  | ThrottlerException: Too Many Requests                                | Se supera el límite de peticiones                                                                                                                                                                      |

## Postcondiciones

- Existe una fila en `ies` en `DRAFT`, un registro de auditoría y la carpeta `<NIT>`.
- Si falla la auditoría o la carpeta, la transacción revierte la fila; una carpeta ya creada no se revierte si falla el commit.

## Contrato de API

### `POST /api/v1/ies`

Headers: `Authorization: Bearer <token>`; en escrituras además `X-CSRF-Token: <token>` y las cookies CSRF firmadas (`csrf_client`, `csrf_token`; con prefijo `__Host-` en producción). Query y path params: ninguno.

| Campo                   | Tipo y restricciones Zod                                                                                                               | Obligatorio |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `name`                  | string, trim, 1-200                                                                                                                    | sí          |
| `taxId`                 | string, se eliminan espacios, 1-30, `^[A-Za-z0-9][A-Za-z0-9.-]*$`, sin `..`                                                            | sí          |
| `contactInfo`           | objeto estricto o `null`: `contactName` (1-150), `email` (email), `phone` (1-30), `address` (1-200), `website` (url), todos opcionales | no          |
| `delegatesGradingModel` | boolean                                                                                                                                | no          |

El esquema es estricto: campos desconocidos (p. ej. `status`) producen `400`.

Solicitud:

```json
{
  "name": "Universidad de Ejemplo",
  "taxId": "900000000-1",
  "contactInfo": { "email": "contacto@example.com" }
}
```

Respuesta `201` (cabecera `Location: /api/v1/ies/{id}`):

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

Códigos: 201, 400, 401, 403, 409, 429 (429 no figura en `docs/openapi.json`).

## Reglas de negocio

- **BR-INS-01**: El NIT se normaliza sin espacios, admite solo letras, dígitos, puntos y guiones (sin `..`) y 1-30 caracteres ([`create-ies.schema.ts:19`](../../../app/src/modules/ies/schemas/create-ies.schema.ts#L19)).
- **BR-INS-02**: El NIT es único sin distinguir mayúsculas y se guarda en mayúsculas ([`ies.service.ts:167`](../../../app/src/modules/ies/ies.service.ts#L167)).
- **BR-INS-03**: Toda IES nace en estado DRAFT; el cliente no puede fijarlo al crear ([`ies.service.ts:54`](../../../app/src/modules/ies/ies.service.ts#L54)).
- **BR-INS-04**: La carpeta de almacenamiento (NIT en mayúsculas) se crea dentro de la transacción y se rechaza si ya contiene archivos ([`ies.service.ts:199`](../../../app/src/modules/ies/ies.service.ts#L199)).

## Componentes involucrados

`IesController`, `IesService`, `PrismaIesDao` (selección en [`ies.module.ts:19`](../../../app/src/modules/ies/ies.module.ts#L19): persistencia real), `TransactionRunner`, `AuditLogger` (`PrismaAuditLogger`), `IesFolders` (`LocalFileStorage`), `IesMapper`.

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: CSRF de doble envío (`X-CSRF-Token` y cookies firmadas; el middleware no exime rutas con Bearer: [`app.setup.ts:82`](../../../app/src/app.setup.ts#L82), [`csrf.ts:36`](../../../app/src/config/csrf.ts#L36)), autenticación (JWT + sesión), rate limit (100 peticiones por segundo por cuenta y ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)) y permiso `ies:configure` ([`index.ts:49`](../../../app/src/common/enums/index.ts#L49)). Deny-by-default: toda ruta declara permiso o `@Can.Anyone()`.
- **Autorización y permiso:** `ies:configure`, solo ADMIN.
- **Roles:** ADMIN.
- **Alcance:** Sin alcance por registro: es un alta global.
- **Validaciones:** Zod estricto; la expresión del NIT impide recorrido de rutas.
- **Abuso:** Solo el rate limit global.
- **Auditoría:** `CREATE`, entidad `ies`, en la transacción; sin `sourceIp`.
- **Riesgos:** El `409` por índice único se atribuye siempre al NIT aunque colisione `schema_name` (improbable).

## Persistencia

- Tabla `public.ies`: lectura por NIT y escritura. `public.audit_logs`: inserción.
- Restricciones: `tax_id` único e índice único `lower(tax_id)`, `schema_name` único y con `CHECK` ([`20261212190000_program_data/migration.sql:297`](../../../app/prisma/migrations/20261212190000_program_data/migration.sql#L297)).
- Transacción interactiva Prisma; concurrencia cubierta por los índices únicos (409).

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["ADMIN"]
  A --> U0(["Registrar IES"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor A as Admin
  participant C as IesController
  participant S as IesService
  participant DB as PostgreSQL
  participant F as IesFolders
  A->>C: POST /api/v1/ies
  C->>S: create(dto, user)
  S->>DB: buscar NIT
  S->>DB: insertar ies DRAFT
  S->>DB: insertar auditoria CREATE
  S->>F: create(NIT)
  C-->>A: 201 IES
```

### Actividad

```mermaid
flowchart TD
  X["POST /ies"] --> V{"Entrada válida"}
  V -- no --> E1["400"]
  V -- si --> N{"NIT libre"}
  N -- no --> E2["409"]
  N -- si --> I["Insertar y auditar"] --> F{"Carpeta sin archivos"}
  F -- no --> E2
  F -- si --> OK["201"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> DRAFT
```

## Pruebas

**Existentes:** `ies.service.spec.ts` (alta DRAFT, auditoría en la transacción, carpeta, NIT duplicado, carpeta ocupada), `ies.schemas.spec.ts`, `ies-schema-name.spec.ts`, `ies.e2e-spec.ts` (201, Location, 409, 400, 401, 403), `ies-periods.integration-spec.ts` (persistencia, rollback si falla la auditoría).

**No cubierto:** Fallo de `IesFolders.create`, carrera de dos altas con el mismo NIT, CSRF y rate limit (el arnés e2e no monta `configureSecurity`, [`test-api.ts:114`](../../../app/test/support/test-api.ts#L114)).

**Recomendadas:** Prueba de integración de altas concurrentes y de fallo del almacenamiento.

## Trazabilidad

| Comportamiento              | Archivo                                                                          | Clase o función           | Evidencia                           |
| --------------------------- | -------------------------------------------------------------------------------- | ------------------------- | ----------------------------------- |
| Alta en DRAFT               | [`ies.service.ts:46`](../../../app/src/modules/ies/ies.service.ts#L46)           | `IesService.create`       | `status: IesStatus.DRAFT`           |
| NIT en mayúsculas y esquema | [`prisma-ies.dao.ts:30`](../../../app/src/modules/ies/dao/prisma-ies.dao.ts#L30) | `PrismaIesDao.create`     | `toUpperCase`, `buildIesSchemaName` |
| Carpeta del NIT             | [`ies.service.ts:199`](../../../app/src/modules/ies/ies.service.ts#L199)         | `IesService.createFolder` | 409 si tiene archivos               |
