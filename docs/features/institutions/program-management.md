# Gestión de programas académicos

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor                           |
| ------------ | ------------------------------- |
| Casos de uso | UC-024, UC-025, UC-026          |
| Nombre       | Gestión de programas académicos |
| Dominio      | institutions                    |
| Estado       | Implementado                    |

## Objetivo

Registrar, editar y activar o desactivar los programas de una IES. No existe borrado.

## Actores

ADMIN.

## Precondiciones

La IES existe (alta); el programa existe (edición).

## Disparador

`POST /api/v1/programs`, `PATCH /api/v1/programs/{id}`, `PATCH /api/v1/programs/{id}/status`.

## Ruta feliz

1. CSRF, autenticación, rate limit y `ies:configure` ([`programs.controller.ts:96`](../../../app/src/modules/programs/programs.controller.ts#L96)).
2. Zod valida el cuerpo.
3. Alta: en transacción comprueba IES y clave (IES, nombre, jornada), crea con `active=true` y audita `CREATE` ([`programs.service.ts:125`](../../../app/src/modules/programs/programs.service.ts#L125)).
4. Edición: lee, comprueba la clave resultante, actualiza nombre, duración o jornada y audita `UPDATE` ([`programs.service.ts:141`](../../../app/src/modules/programs/programs.service.ts#L141)).
5. Estado: lee, rechaza si ya tiene ese valor, actualiza `active` y audita `STATUS_CHANGE` ([`programs.service.ts:173`](../../../app/src/modules/programs/programs.service.ts#L173)).
6. Responde con el programa y su número de beneficiarios (`201` en alta, `200` en el resto).

## Flujos alternativos

- El estado de la IES no se comprueba: puede crearse un programa en una IES `DRAFT` o `INACTIVE`.
- Un programa puede conservar su nombre al editar (se excluye su propio id).

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                                                    | Condición y origen                                                                                                       |
| ---- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 400  | Lista de mensajes de validación Zod                        | Entrada que no cumple los esquemas de programa                                                                           |
| 401  | Unauthorized                                               | Sin token o sesión inválida                                                                                              |
| 403  | Forbidden                                                  | El rol no tiene el permiso ([`programs.controller.ts:97`](../../../app/src/modules/programs/programs.controller.ts#L97)) |
| 403  | Invalid or missing CSRF token (`code: INVALID_CSRF_TOKEN`) | Escritura sin token CSRF válido ([`csrf.ts:101`](../../../app/src/config/csrf.ts#L101))                                  |
| 404  | IES "…" does not exist.                                    | Alta ([`programs.service.ts:222`](../../../app/src/modules/programs/programs.service.ts#L222))                           |
| 404  | Program "…" does not exist.                                | [`programs.service.ts:216`](../../../app/src/modules/programs/programs.service.ts#L216)                                  |
| 409  | The IES already has a program "…" with schedule ….         | [`programs.service.ts:233`](../../../app/src/modules/programs/programs.service.ts#L233)                                  |
| 409  | The IES already has a program with that name and schedule. | Índice único ([`prisma-program.dao.ts:20`](../../../app/src/modules/programs/dao/prisma-program.dao.ts#L20))             |
| 409  | The program is already active. / inactive.                 | [`programs.service.ts:181`](../../../app/src/modules/programs/programs.service.ts#L181)                                  |
| 429  | ThrottlerException: Too Many Requests                      | Se supera el límite de peticiones                                                                                        |

## Postcondiciones

Programa creado o modificado y auditado. Un programa inactivo conserva sus beneficiarios.

## Contrato de API

Headers: `Authorization: Bearer <token>`; en escrituras además `X-CSRF-Token: <token>` y las cookies CSRF firmadas (`csrf_client`, `csrf_token`; con prefijo `__Host-` en producción).

### `POST /api/v1/programs`

| Campo               | Restricciones                       | Obligatorio |
| ------------------- | ----------------------------------- | ----------- |
| `iesId`             | string 1-100 sin espacios alrededor | sí          |
| `name`              | string, trim, 1-200                 | sí          |
| `durationSemesters` | entero 1-20                         | sí          |
| `schedule`          | `DAY`, `NIGHT`, `MIXED`, `VIRTUAL`  | sí          |

```json
{
  "iesId": "11111111-1111-4111-8111-111111111111",
  "name": "Ingeniería de Sistemas",
  "durationSemesters": 10,
  "schedule": "DAY"
}
```

Respuesta `201` con `Location`:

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

Códigos: 201, 400, 401, 403, 404, 409, 429.

### `PATCH /api/v1/programs/{id}`

Path `id`. Cuerpo estricto: `name`, `durationSemesters`, `schedule` (opcionales, al menos uno), `reason` (1-500 o `null`). `iesId` y `active` se rechazan.

```json
{ "durationSemesters": 9, "reason": "Reforma curricular" }
```

Respuesta `200`: programa (formato anterior). Códigos: 200, 400, 401, 403, 404, 409, 429.

### `PATCH /api/v1/programs/{id}/status`

Cuerpo estricto: `active` (boolean, obligatorio), `reason` (1-500 o `null`).

```json
{ "active": false, "reason": "Sin nuevas cohortes" }
```

Respuesta `200`: programa. Códigos: 200, 400, 401, 403, 404, 409, 429.

## Reglas de negocio

- **BR-INS-10**: Un programa es único por IES, nombre (sin distinguir mayúsculas) y jornada ([`programs.service.ts:226`](../../../app/src/modules/programs/programs.service.ts#L226)).
- **BR-INS-11**: La duración del programa es un entero de 1 a 20 semestres ([`create-program.schema.ts:16`](../../../app/src/modules/programs/schemas/create-program.schema.ts#L16)).
- **BR-INS-12**: Un programa nace activo, en una IES existente, y su IES no puede cambiar ([`programs.service.ts:125`](../../../app/src/modules/programs/programs.service.ts#L125)).
- **BR-INS-13**: Los programas no se borran: se activan o desactivan; repetir el estado actual es un conflicto ([`programs.service.ts:180`](../../../app/src/modules/programs/programs.service.ts#L180)).

## Componentes involucrados

`ProgramsController`, `ProgramsService`, `PrismaProgramDao` y `PrismaProgramBeneficiaryDao` (persistencia real, [`programs.module.ts:19`](../../../app/src/modules/programs/programs.module.ts#L19)), `AuditLogWriter`, `TransactionRunner`, `ProgramMapper`.

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: CSRF de doble envío (`X-CSRF-Token` y cookies firmadas; el middleware no exime rutas con Bearer: [`app.setup.ts:82`](../../../app/src/app.setup.ts#L82), [`csrf.ts:36`](../../../app/src/config/csrf.ts#L36)), autenticación (JWT + sesión), rate limit (100 peticiones por segundo por cuenta y ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)) y permiso `ies:configure` ([`index.ts:49`](../../../app/src/common/enums/index.ts#L49)). Deny-by-default: toda ruta declara permiso o `@Can.Anyone()`.
- **Autorización y permiso:** `ies:configure`.
- **Roles:** ADMIN.
- **Alcance:** Global.
- **Validaciones:** Zod estricto.
- **Abuso:** Rate limit global.
- **Auditoría:** `AuditLogWriter` en la misma transacción con `userRole`, `iesId`, `reason`; sin `sourceIp`.
- **Riesgos:** Unicidad sin distinguir mayúsculas solo en la aplicación (F-INS-07). Cambiar la duración no se contrasta con los beneficiarios inscritos (F-INS-14).

## Persistencia

`public.programs` (único `ies_id,name,schedule`; `CHECK duration_semesters > 0`; FK a `ies` con `RESTRICT`), `public.audit_logs`; lectura de `<esquema>.beneficiaries` para el conteo (fuera de la transacción).

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["ADMIN"]
  A --> U0(["Registrar programa"])
  A --> U1(["Editar programa"])
  A --> U2(["Activar o desactivar programa"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor A as Admin
  participant S as ProgramsService
  participant DB as PostgreSQL
  A->>S: POST /api/v1/programs
  S->>DB: comprobar IES y clave
  S->>DB: insertar programa
  S->>DB: auditar CREATE
  S-->>A: 201 programa
```

### Actividad

```mermaid
flowchart TD
  X["Alta de programa"] --> I{"IES existe"}
  I -- no --> N["404"]
  I -- si --> K{"Clave libre"}
  K -- no --> C["409"]
  K -- si --> OK["Crear y auditar"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> Activo
  Activo --> Inactivo: status false
  Inactivo --> Activo: status true
```

## Pruebas

**Existentes:** `programs.service.spec.ts`, `program.schemas.spec.ts`, `programs.e2e-spec.ts` (DAOs en memoria).

**No cubierto:** DAOs Prisma, carrera de duplicados que difieren en mayúsculas, rol SUPERVISOR en escrituras.

**Recomendadas:** Prueba de integración PostgreSQL del DAO y de unicidad.

## Trazabilidad

| Comportamiento      | Archivo                                                                                 | Clase o función          | Evidencia              |
| ------------------- | --------------------------------------------------------------------------------------- | ------------------------ | ---------------------- |
| Alta activa         | [`programs.service.ts:130`](../../../app/src/modules/programs/programs.service.ts#L130) | `ProgramsService.create` | `active: true`         |
| Conflicto de estado | [`programs.service.ts:180`](../../../app/src/modules/programs/programs.service.ts#L180) | `updateStatus`           | 409                    |
| Unicidad            | [`programs.service.ts:226`](../../../app/src/modules/programs/programs.service.ts#L226) | `assertKeyIsAvailable`   | `findByKey` insensible |
