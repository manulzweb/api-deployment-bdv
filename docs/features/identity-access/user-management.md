# Administración de usuarios (HU-21)

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

[UC-007](../../use-cases/identity-access/UC-007-create-user.md), [UC-008](../../use-cases/identity-access/UC-008-list-users.md), [UC-009](../../use-cases/identity-access/UC-009-get-user.md), [UC-010](../../use-cases/identity-access/UC-010-update-user.md), [UC-011](../../use-cases/identity-access/UC-011-change-user-status.md) · identity-access · Estado: **Implementado**.

## Objetivo

Crear cuentas de Secretaría y de operadores IES, consultarlas, cambiar nombre, rol o IES y activarlas o desactivarlas.

## Actores

`ADMIN` (único con `users:manage`).

## Precondiciones

JWT de un `ADMIN` y, en escrituras, `X-CSRF-Token` con sus cookies.

## Disparador

Rutas `/api/v1/users`.

## Ruta feliz (crear)

1. CSRF, autenticación y `users:manage` ([controlador](../../../app/src/modules/users/users.controller.ts#L60)).
2. `AuditInterceptor` (acción `CREATE`) y después la validación Zod de `createUserSchema`.
3. `assertCoherentScope(role, iesId)`; si hay `iesId`, la IES debe existir y no estar `INACTIVE`; el correo no debe existir.
4. `BetterAuthUsersDao.create` inserta `user` `ACTIVE`, sin contraseña ni `account`, `emailVerified: false`.
5. `PasswordLinkInvitation.send` guarda un token de 48 h en `verification` y envía `<FRONTEND_URL>/reset-password?token=...` ([invitación](../../../app/src/modules/users/password-link-invitation.ts#L35)).
6. Se escribe la bitácora y se responde 201 con `Location` y `UserResponse`.

### Listar y consultar

`findAll` pagina ordenando por nombre, con filtros `staffOnly`, `role`, `status`, `iesId`, `search` (contiene, sin distinguir mayúsculas, sobre nombre y correo; `%`, `_` y `\` se escapan en SQL) ([DAO](../../../app/src/modules/users/dao/better-auth-users.dao.ts#L75)). `findOne` responde 404 si no existe.

### Actualizar

1. El interceptor exige `reason` de 5 a 500 caracteres y lee el valor anterior.
2. Si el cuerpo trae `role`, todo corre dentro de `withAdminsLocked` (bloquea a los administradores activos).
3. No se editan cuentas `STUDENT`. Al dejar de ser operador se borra el `iesId` salvo que el cuerpo diga otra cosa.
4. Se valida coherencia y la IES nueva. Si cambia el rol: no puede ser uno mismo y debe quedar otro administrador activo.

### Cambiar estado

- `INACTIVE` (bajo bloqueo): no a uno mismo, no repetido, no al último administrador; actualiza `status` y **borra las sesiones** ([servicio](../../../app/src/modules/users/users.service.ts#L80)).
- `ACTIVE`: no repetido; si tiene IES, debe ser utilizable. No usa bloqueo.
- Aplica también a cuentas `STUDENT`.

## Flujos alternativos

- El correo de invitación falla: la cuenta se crea igual (201) y se registra el error sin el correo. No hay endpoint de reenvío; el usuario depende de `forgot-password`, cuyo enlace hoy falla (F-IAM-001).
- Carrera por el mismo correo: el error de inserción se reinterpreta como 409 ([`insert`](../../../app/src/modules/users/users.service.ts#L139)).
- `UsersModule` exporta `AccountInvitation`, que también usa el módulo de beneficiarios para las cuentas de estudiante.

## Flujos de excepción

| Status    | Mensaje                                                                              | Condición                                             | Origen                                                                       |
| --------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| 400       | `An IES operator requires an iesId.` / `The role <role> cannot be linked to an IES.` | rol e IES incoherentes                                | [reglas](../../../app/src/modules/users/rules/user-rules.ts#L8)              |
| 400       | `IES "<id>" does not exist.` / `IES "<id>" is inactive.`                             | IES no utilizable                                     | [servicio](../../../app/src/modules/users/users.service.ts#L183)             |
| 400       | `A reason of at least 5 characters is required.` y variantes                         | motivo ausente, no textual, corto o largo             | [`audited-request.ts`](../../../app/src/common/utils/audited-request.ts#L29) |
| 400       | `At least one editable field must be provided.` y errores Zod                        | cuerpo o query inválidos, campos extra, rol `STUDENT` | [schema](../../../app/src/modules/users/schemas/update-user.schema.ts#L17)   |
| 401 / 403 |                                                                                      | sin identidad / sin `users:manage` o CSRF inválido    | [control de acceso](access-control.md)                                       |
| 404       | `User "<id>" does not exist.`                                                        | id inexistente                                        | [servicio](../../../app/src/modules/users/users.service.ts#L173)             |
| 409       | `The email "<email>" is already in use.`                                             | correo repetido                                       | [servicio](../../../app/src/modules/users/users.service.ts#L179)             |
| 409       | `Student accounts are managed with their beneficiary record.`                        | PATCH de un estudiante                                | [servicio](../../../app/src/modules/users/users.service.ts#L116)             |
| 409       | `You cannot change your own role or deactivate your own account.`                    | acción sobre sí mismo                                 | [reglas](../../../app/src/modules/users/rules/user-rules.ts#L23)             |
| 409       | `The last active administrator cannot lose access.`                                  | último administrador                                  | [reglas](../../../app/src/modules/users/rules/user-rules.ts#L32)             |
| 409       | `The account is already inactive.` / `The account is already active.`                | estado repetido                                       | [servicio](../../../app/src/modules/users/users.service.ts#L85)              |

## Postcondiciones

Cuenta creada o modificada y entrada en la bitácora (mejor esfuerzo). Un cambio de rol se aplica a la siguiente petición del afectado sin cerrar su sesión.

## Contrato de API

Headers comunes: `Authorization: Bearer <jwt>`; en `POST` y `PATCH` además `X-CSRF-Token` (de `GET /api/v1/csrf-token`) con sus cookies.

`UserResponse`: `id`, `email`, `name`, `role`, `status`, `iesId` (nullable), `studentId` (nullable), `createdAt`, `updatedAt` (ISO 8601). Nunca incluye credenciales.

### POST /api/v1/users

Body estricto: `email` (email, máx. 254, se normaliza a minúsculas) · `name` (1 a 150, recortado) · `role` (`ADMIN`, `SUPERVISOR`, `IES_OPERATOR`) · `iesId` (string 1 a 100 sin espacios alrededor, nullable, opcional). Respuestas 201, 400, 401, 403, 409.

```json
{
  "email": "ana@example.com",
  "name": "Ana Demo",
  "role": "IES_OPERATOR",
  "iesId": "ies_demo"
}
```

```json
{
  "id": "usr_demo",
  "email": "ana@example.com",
  "name": "Ana Demo",
  "role": "IES_OPERATOR",
  "status": "ACTIVE",
  "iesId": "ies_demo",
  "studentId": null,
  "createdAt": "2026-12-21T10:00:00.000Z",
  "updatedAt": "2026-12-21T10:00:00.000Z"
}
```

### GET /api/v1/users

Query estricta: `page` (entero ≥1, por defecto 1) · `limit` (1 a 100, por defecto 20) · `staffOnly` (solo `"true"`) · `role` · `status` (`ACTIVE`, `INACTIVE`) · `iesId` · `search` (1 a 150). Respuestas 200, 400, 401, 403.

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

### GET /api/v1/users/{id}

`id`: string 1 a 100 sin espacios alrededor. Respuestas 200 (`UserResponse`), 400, 401, 403, 404.

### PATCH /api/v1/users/{id}

Body estricto: `name?`, `role?`, `iesId?` (nullable), `reason` (5 a 500, obligatorio); al menos un campo editable. Respuestas 200, 400, 401, 403, 404, 409.

```json
{ "role": "SUPERVISOR", "reason": "Cambio de funciones" }
```

### PATCH /api/v1/users/{id}/status

Body estricto: `status` (`ACTIVE`, `INACTIVE`) · `reason` (5 a 500). Respuestas 200, 400, 401, 403, 404, 409.

```json
{ "status": "INACTIVE", "reason": "Salida del programa" }
```

## Reglas de negocio

- BR-IAM-019: solo `ADMIN` administra usuarios ([enums](../../../app/src/common/enums/index.ts)).
- BR-IAM-020: roles asignables sin `STUDENT` ([types](../../../app/src/modules/users/users.types.ts#L8)).
- BR-IAM-021: operador con exactamente una IES; Secretaría sin IES ([reglas](../../../app/src/modules/users/rules/user-rules.ts#L12)).
- BR-IAM-022: la IES debe existir y no estar `INACTIVE` ([servicio](../../../app/src/modules/users/users.service.ts#L183)).
- BR-IAM-023: correo único sin distinguir mayúsculas ([servicio](../../../app/src/modules/users/users.service.ts#L177)).
- BR-IAM-024: la cuenta nace sin contraseña; un fallo de correo no la deshace ([invitación](../../../app/src/modules/users/password-link-invitation.ts#L35)).
- BR-IAM-025: las cuentas de estudiante no se editan con `PATCH /users/{id}` ([servicio](../../../app/src/modules/users/users.service.ts#L116)).
- BR-IAM-026: nadie cambia su rol ni se desactiva ([reglas](../../../app/src/modules/users/rules/user-rules.ts#L23)).
- BR-IAM-027: siempre queda un administrador activo, también bajo concurrencia ([DAO](../../../app/src/modules/users/dao/better-auth-users.dao.ts#L138)).
- BR-IAM-028: desactivar cierra las sesiones ([servicio](../../../app/src/modules/users/users.service.ts#L94)).
- BR-IAM-029: no se repite el estado actual ([servicio](../../../app/src/modules/users/users.service.ts#L84)).
- BR-IAM-030: los cambios exigen motivo de 5 a 500 caracteres ([schema](../../../app/src/modules/users/schemas/update-user.schema.ts#L12)).
- BR-IAM-031: dejar de ser operador elimina la IES ([servicio](../../../app/src/modules/users/users.service.ts#L149)).

## Componentes involucrados

`UsersController`, `UsersService`, `UsersDao` ligado a `BetterAuthUsersDao` en [`users.module.ts`](../../../app/src/modules/users/users.module.ts#L16) (persistencia real; `InMemoryUsersDao` solo en pruebas), `UsersMapper`, `PasswordLinkInvitation`, `IesService`.

## Seguridad

Permiso `users:manage`; sin filtro de alcance adicional (solo lo tiene el rol global). Auditoría por `@Auditable` en `POST` y los dos `PATCH`; la bitácora guarda cuerpo (correo y nombre incluidos) y no es atómica con el cambio (F-IAM-008).

## Persistencia

`user`, `session` (borrado), `verification` (invitación), `audit_logs`. Restricciones: `email` único, `studentId` único, `user_status_check`, `user_role_check`, `user_role_scope_check`, FK a `ies` y `beneficiary_index` ([migraciones](../../../app/prisma/migrations)). Concurrencia: `withAdminsLocked` reescribe `status` de los administradores activos para bloquear sus filas. La actualización solo de nombre corre sin bloqueo y reescribe `iesId`: con un cambio de rol simultáneo puede fallar por la restricción (F-IAM-009, potencial).

## Diagramas

```mermaid
flowchart LR
  A(["Administrador"]) --> U7["UC-007 Crear"]
  A --> U8["UC-008 Listar"]
  A --> U9["UC-009 Consultar"]
  A --> U10["UC-010 Actualizar"]
  A --> U11["UC-011 Cambiar estado"]
```

```mermaid
sequenceDiagram
  participant A as Admin
  participant C as UsersController
  participant S as UsersService
  participant D as UsersDao
  participant I as Invitation
  A->>C: POST /api/v1/users
  C->>S: create
  S->>D: findByEmail y create
  S->>I: send
  S-->>C: user
  C->>C: AuditInterceptor registra
  C-->>A: 201
```

```mermaid
flowchart TD
  A["Desactivar"] --> B["Bloquear administradores"] --> C{"Es uno mismo"}
  C -- si --> X["409"]
  C -- no --> D{"Ya inactivo o ultimo admin"}
  D -- si --> X
  D -- no --> E["status INACTIVE"] --> F["Borrar sesiones"] --> G["200"]
```

```mermaid
stateDiagram-v2
  [*] --> ACTIVE : creacion
  ACTIVE --> INACTIVE : desactivar
  INACTIVE --> ACTIVE : reactivar
```

## Pruebas

- Unitarias: [`users.service.spec.ts`](../../../app/src/modules/users/users.service.spec.ts), [`user-rules.spec.ts`](../../../app/src/modules/users/rules/user-rules.spec.ts), [`users.schemas.spec.ts`](../../../app/src/modules/users/schemas/users.schemas.spec.ts), [`users.mapper.spec.ts`](../../../app/src/modules/users/mapper/users.mapper.spec.ts), [`password-link-invitation.spec.ts`](../../../app/src/modules/users/password-link-invitation.spec.ts).
- e2e: [`users.e2e-spec.ts`](../../../app/test/users.e2e-spec.ts). Integración PostgreSQL: [`users.integration-spec.ts`](../../../app/test/users.integration-spec.ts) (concurrencia, correo, `LIKE`, auditoría).
- No cubierto: contenido de la bitácora de usuarios, CSRF en estas rutas, carrera nombre y rol, desactivar un estudiante.

## Trazabilidad

| Comportamiento       | Archivo                                                                                      | Clase o función          | Evidencia                 |
| -------------------- | -------------------------------------------------------------------------------------------- | ------------------------ | ------------------------- |
| Alta e invitación    | [users.service.ts](../../../app/src/modules/users/users.service.ts#L33)                      | `create`                 | users.e2e-spec.ts         |
| Actualización        | [users.service.ts](../../../app/src/modules/users/users.service.ts#L109)                     | `applyUpdate`            | users.service.spec.ts     |
| Estado               | [users.service.ts](../../../app/src/modules/users/users.service.ts#L80)                      | `deactivate`, `activate` | users.e2e-spec.ts         |
| Último administrador | [better-auth-users.dao.ts](../../../app/src/modules/users/dao/better-auth-users.dao.ts#L138) | `withAdminsLocked`       | users.integration-spec.ts |
