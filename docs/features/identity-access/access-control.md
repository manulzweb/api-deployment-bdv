# Usuario actual y control de acceso (autenticación, permisos y alcance)

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

[UC-004](../../use-cases/identity-access/UC-004-get-current-user.md) · dominio identity-access · Estado: **Implementado**.

## Objetivo

Identificar al usuario de cada petición, aplicar permisos por rol y limitar los datos a su alcance. `GET /api/v1/auth/me` expone el resultado.

## Actores

Cualquier usuario autenticado.

## Precondiciones

JWT vigente obtenido con [refresh](session-authentication.md).

## Disparador

Cualquier petición a una ruta no pública.

## Ruta feliz

1. Capas 1 y 2: `JwtSignatureProvider` verifica firma EdDSA (claves JWKS leídas en proceso), `iss`, `aud`, y exige `exp`, `iat`, `sub`, `sid`, con 5 s de tolerancia ([provider](../../../app/src/modules/auth/providers/jwt-signature.provider.ts#L39)).
2. Capas 3 y 4: `AuthenticatedUserService.find` lee en paralelo sesión y usuario; la sesión debe existir, ser del usuario y no estar vencida; el usuario debe existir, estar `ACTIVE` y tener un rol conocido ([servicio](../../../app/src/modules/auth/services/authenticated-user.service.ts#L39)).
3. Construye `AuthUser` con rol, permisos (`PERMISSIONS_BY_ROLE`) y alcance leídos de la base de datos.
4. Capa 5: `@RequirePermission(...)` evalúa `AccessPolicy.has`; basta uno de los permisos indicados ([decorador](../../../app/src/common/decorators/require-permission.decorator.ts#L21)). `@Can.Anyone()` admite cualquier autenticado; `@Public()` no exige identidad.
5. Guard `ClientThrottlerGuard`: cuota de 100 peticiones por segundo compartida por `user:<id>`, o por `ip:<ip>` sin usuario ([guard](../../../app/src/common/guards/client-throttler.guard.ts#L13)).
6. Capa 6: los servicios llaman a `ScopeService` (`filterFor`, `assertIesAccess`, `assertStudentAccess`, `assertCanConfigureGradingModel`).
7. `GET /auth/me` devuelve el `AuthUser`.

## Flujos alternativos

Alcance por rol: `ADMIN` y `SUPERVISOR` → `GLOBAL`; `IES_OPERATOR` → `IES`; `STUDENT` → `STUDENT` (con `iesId` posiblemente nulo).

### Matriz de permisos

Fuente: [`enums/index.ts`](../../../app/src/common/enums/index.ts).

| Permiso                                                                                                                                                                        | ADMIN | SUPERVISOR | IES_OPERATOR             | STUDENT |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- | ---------- | ------------------------ | ------- |
| `benefit:reverse`, `students:view`                                                                                                                                             | sí    | sí         | solo `students:view`     | no      |
| `ies:configure`, `self-report:configure`, `audit-log:view`, `users:manage`, `period:reopen`, `period-closure:approve`, `tracking-record:review`, `promotion:approve-exception` | sí    | no         | no                       | no      |
| `grading-model:configure`                                                                                                                                                      | sí    | no         | sí (si la IES lo delega) | no      |
| `students:manage`, `promotion:run`                                                                                                                                             | sí    | no         | sí                       | no      |
| `tracking-record:create`, `period-closure:request`, `plan:edit`, `wellbeing:record`                                                                                            | no    | no         | sí                       | no      |
| `plan:approve`                                                                                                                                                                 | sí    | sí         | no                       | no      |
| `plan:activities:record`                                                                                                                                                       | no    | no         | sí                       | sí      |
| `self-report:fill`                                                                                                                                                             | no    | no         | no                       | sí      |
| `evidence:upload`                                                                                                                                                              | sí    | no         | sí                       | sí      |
| `reports:view`                                                                                                                                                                 | sí    | sí         | sí                       | sí      |
| `export`                                                                                                                                                                       | sí    | sí         | sí                       | no      |
| `wellbeing:view`                                                                                                                                                               | sí    | no         | sí                       | no      |

## Flujos de excepción

| Status                      | Condición                                                                   | Origen                                                                               |
| --------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 401                         | sin token, firma, algoritmo, `iss`, `aud` o expiración inválidos            | [provider](../../../app/src/modules/auth/providers/jwt-signature.provider.ts#L46)    |
| 401                         | sesión inexistente, ajena o vencida; usuario inexistente o no `ACTIVE`      | [servicio](../../../app/src/modules/auth/services/authenticated-user.service.ts#L46) |
| 401 `misconfigured_account` | rol desconocido, operador sin IES, estudiante sin registro                  | [servicio](../../../app/src/modules/auth/services/authenticated-user.service.ts#L66) |
| 403                         | rol sin permiso, o ruta sin ninguna declaración de acceso (deny by default) | [decorador](../../../app/src/common/decorators/require-permission.decorator.ts#L18)  |
| 404                         | registro fuera del alcance                                                  | [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts#L34)    |
| 403                         | configurar un modelo de calificación no permitido                           | [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts#L63)    |
| 429                         | cuota excedida                                                              | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                              |

## Postcondiciones

No modifica datos.

## Contrato de API

### GET /api/v1/auth/me

Header `Authorization: Bearer <jwt>`. Sin parámetros ni cuerpo. Respuestas 200, 401, 429.

```json
{
  "id": "usr_demo",
  "sessionId": "ses_demo",
  "email": "operator@example.com",
  "name": "Operador Demo",
  "role": "IES_OPERATOR",
  "scope": { "type": "IES", "iesId": "ies_demo" },
  "permissions": ["students:view", "students:manage"]
}
```

(lista de permisos abreviada).

## Reglas de negocio

- BR-IAM-001: solo un JWT Bearer autentica la API ([provider](../../../app/src/modules/auth/providers/jwt-signature.provider.ts#L46)).
- BR-IAM-002: rol, permisos y alcance salen de la base de datos en cada petición ([servicio](../../../app/src/modules/auth/services/authenticated-user.service.ts#L71)).
- BR-IAM-003: la sesión debe seguir existiendo y ser del usuario ([servicio](../../../app/src/modules/auth/services/authenticated-user.service.ts#L46)).
- BR-IAM-004: falla cerrado ante estado o rol desconocido ([servicio](../../../app/src/modules/auth/services/authenticated-user.service.ts#L61)).
- BR-IAM-005: operador requiere `iesId`, estudiante requiere `studentId` ([servicio](../../../app/src/modules/auth/services/authenticated-user.service.ts#L93)).
- BR-IAM-006: ruta sin declaración de acceso → 403 ([decorador](../../../app/src/common/decorators/require-permission.decorator.ts#L18)).
- BR-IAM-007: fuera de alcance → 404 ([`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts#L41)).
- BR-IAM-036: límite global 100 peticiones por segundo por cuenta o IP ([`throttle.ts`](../../../app/src/config/throttle.ts#L8)).
- BR-IAM-037: toda escritura fuera de las rutas de autenticación exige `X-CSRF-Token` ([`app.setup.ts`](../../../app/src/app.setup.ts#L82)).

## Componentes involucrados

`JwtSignatureProvider`, `AuthenticatedUserService`, `SessionDao`, `UserDao` (ambos sobre el adaptador de better-auth), `userRecordSchema`, `AccessPolicy`, `ScopeService`, decoradores de [`common/decorators`](../../../app/src/common/decorators/index.ts).

## Seguridad

Un cambio de rol o de estado surte efecto en la siguiente petición con el mismo JWT. El JWT no contiene rol. La cuota es en memoria (no compartida entre instancias: el módulo no configura almacenamiento).

## Persistencia

Solo lecturas de `session` y `user`; dos consultas por petición autenticada.

## Diagramas

```mermaid
flowchart LR
  U(["Usuario autenticado"]) --> A["UC-004 Consultar usuario actual"]
```

```mermaid
sequenceDiagram
  participant C as Cliente
  participant J as JwtProvider
  participant S as AuthUserService
  participant D as PostgreSQL
  participant G as Guards
  C->>J: Bearer JWT
  J->>J: firma, iss, aud, exp
  J->>S: sub y sid
  S->>D: session y user
  S-->>G: AuthUser
  G-->>C: 200 AuthUser
```

```mermaid
flowchart TD
  A["Peticion"] --> B{"JWT valido"}
  B -- no --> X["401"]
  B -- si --> C{"Sesion y cuenta validas"}
  C -- no --> X
  C -- si --> D{"Permiso"}
  D -- no --> Y["403"]
  D -- si --> E{"Dentro del alcance"}
  E -- no --> Z["404"]
  E -- si --> F["Controlador"]
```

## Pruebas

- Existentes: [`access.policy.spec.ts`](../../../app/src/common/guards/access.policy.spec.ts) (matriz y alcance), [`auth.integration.spec.ts`](../../../app/src/modules/auth/auth.integration.spec.ts) (JWT falsificados, 403, 404, cambio de rol, logout), [`throttle.e2e-spec.ts`](../../../app/test/throttle.e2e-spec.ts) (cuota y proxy).
- No cubierto: `misconfigured_account` para operador o estudiante sin vínculo, JWT vencido, `iss` y `aud` erróneos, sesión de otro usuario.
- Recomendado: casos unitarios de `AuthenticatedUserService`.

## Trazabilidad

| Comportamiento   | Archivo                                                                                                   | Clase o función        | Evidencia                |
| ---------------- | --------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------ |
| Firma y claims   | [jwt-signature.provider.ts](../../../app/src/modules/auth/providers/jwt-signature.provider.ts#L32)        | `JwtSignatureProvider` | auth.integration.spec.ts |
| Sesión y usuario | [authenticated-user.service.ts](../../../app/src/modules/auth/services/authenticated-user.service.ts#L33) | `find`, `scopeFor`     | auth.integration.spec.ts |
| Permisos         | [access.policy.ts](../../../app/src/common/guards/access.policy.ts#L22)                                   | `AccessPolicy.has`     | access.policy.spec.ts    |
| Alcance          | [scope.service.ts](../../../app/src/modules/auth/services/scope.service.ts#L23)                           | `ScopeService`         | auth.integration.spec.ts |
