# Autenticación y sesiones (login, token de acceso, cierre de sesión)

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-001](../../use-cases/identity-access/UC-001-sign-in.md), [UC-002](../../use-cases/identity-access/UC-002-issue-access-token.md), [UC-003](../../use-cases/identity-access/UC-003-sign-out.md)
- Dominio: identity-access · Estado: **Implementado** (con brechas de seguridad, ver «Riesgos»)

## Objetivo

Crear una sesión con correo y contraseña (cookie), canjearla por un JWT de 10 minutos para llamar a la API y cerrarla con efecto inmediato. La autenticación la ejecuta better-auth; las rutas de Nest delegan en `auth.api.*`.

## Actores

Cualquier cuenta `ACTIVE`: `ADMIN`, `SUPERVISOR`, `IES_OPERATOR`, `STUDENT`.

## Precondiciones

- La cuenta existe y tiene contraseña (no hay auto-registro, [`disableSignUp`](../../../app/src/modules/auth/config/better-auth.config.ts#L52)).
- Variables `BETTER_AUTH_SECRET` (32 caracteres o más), `DATABASE_URL` y, en producción, `BETTER_AUTH_URL` ([`readAuthConfig`](../../../app/src/modules/auth/config/auth.config.ts#L23)). Si faltan, la aplicación no arranca.

## Disparador

El cliente envía `POST /api/v1/auth/login`, `/refresh` o `/logout`.

## Ruta feliz

1. `POST /api/v1/auth/login`. Ruta `@Public()` y sin token CSRF ([`authRoutes`](../../../app/src/app.setup.ts#L24)). Aplica el límite global de peticiones.
2. `loginSchema` valida el cuerpo y descarta campos desconocidos ([schema](../../../app/src/modules/auth/schemas/login.schema.ts#L14)).
3. `auth.api.signInEmail` verifica la contraseña contra `account`.
4. Antes de insertar la sesión, `assertActiveAccount` exige `user.status = ACTIVE` ([config](../../../app/src/modules/auth/config/better-auth.config.ts#L61)).
5. Se inserta la fila en `session` y la respuesta 200 de better-auth se devuelve tal cual (`asResponse: true`) con la cookie de sesión.
6. `POST /api/v1/auth/refresh` con la cookie: `auth.api.getToken` emite un JWT EdDSA (Ed25519) con `iss`, `aud`, `sub` (usuario), `sid` (sesión) y expiración de 10 minutos; no incluye el rol ([plugin `jwt`](../../../app/src/modules/auth/config/better-auth.config.ts#L97)).
7. El cliente llama a la API con `Authorization: Bearer <jwt>` (ver [control de acceso](access-control.md)).
8. `POST /api/v1/auth/logout`: `auth.api.signOut` borra la sesión; si responde OK, el controlador devuelve 204 sin cuerpo conservando las cabeceras `Set-Cookie` ([controlador](../../../app/src/modules/auth/controllers/auth.controller.ts#L90)).

## Flujos alternativos

- `rememberMe` (booleano opcional) se pasa a better-auth.
- Logout sin sesión: better-auth responde OK y la ruta devuelve 204.
- Las rutas nativas `/api/auth/*` siguen montadas y expuestas ([`mountBetterAuth`](../../../app/src/modules/auth/setup/mount-better-auth.ts#L29)); ver «Rutas nativas».

## Flujos de excepción

| Status | Mensaje / código                                     | Condición                                                       | Origen                                                                                                 |
| ------ | ---------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 400    | lista de errores de validación                       | correo mal formado, contraseña vacía o de más de 128 caracteres | [`login.schema.ts`](../../../app/src/modules/auth/schemas/login.schema.ts#L14)                         |
| 401    | cuerpo de better-auth `{ code, message }`            | correo o contraseña incorrectos                                 | librería, vía [`auth.controller.ts`](../../../app/src/modules/auth/controllers/auth.controller.ts#L58) |
| 401    | `ACCOUNT_INACTIVE` · `The account is inactive.`      | cuenta `INACTIVE`, sin estado o inexistente al crear la sesión  | [`better-auth.config.ts`](../../../app/src/modules/auth/config/better-auth.config.ts#L125)             |
| 401    | cuerpo de better-auth                                | `refresh` sin sesión válida                                     | [`auth.controller.ts`](../../../app/src/modules/auth/controllers/auth.controller.ts#L74)               |
| 429    | límite global (100 peticiones por segundo y cliente) | exceso de peticiones                                            | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                |

Los errores que devuelve better-auth no tienen la forma `ApiError` (`statusCode`, `message`) que declara `docs/openapi.json` (F-IAM-015).

## Postcondiciones

Login: existe una fila en `session`. Logout: la fila se elimina y los JWT ya emitidos para ella dejan de funcionar en la siguiente petición (capa 3).

## Contrato de API

### POST /api/v1/auth/login

- Headers: `Content-Type: application/json`. Sin CSRF ni Bearer.
- Body: `email` (string, formato email, obligatorio) · `password` (string, 1 a 128) · `rememberMe` (boolean, opcional).
- Respuestas: 200, 400, 401, 429.
- Response 200 (formato de better-auth 1.7): `redirect`, `token` (token de sesión), `user`; cabecera `Set-Cookie`.

```http
POST /api/v1/auth/login
Content-Type: application/json

{ "email": "operator@example.com", "password": "<password>" }
```

```json
{
  "redirect": false,
  "token": "<session-token>",
  "user": {
    "id": "usr_demo",
    "email": "operator@example.com",
    "name": "Operador Demo"
  }
}
```

### POST /api/v1/auth/refresh

- Cookie de sesión obligatoria. Sin cuerpo. Respuestas: 200, 401, 429.
- Response: `{ "token": "<jwt>" }`.

### POST /api/v1/auth/logout

- Cookie de sesión. Sin cuerpo. Respuestas: 204 (con `Set-Cookie` que borra la sesión), 429.

### Rutas nativas de better-auth (`/api/auth/*`)

No figuran en `docs/openapi.json`, quedan fuera del límite de Nest y de CSRF, y son accesibles para el cliente: entre otras `sign-in/email`, `sign-out`, `token`, `jwks`, `get-session`, `list-sessions`, `revoke-sessions`, `update-user`, `change-password`, `request-password-reset`, `reset-password`. `/api/auth/reference` solo existe fuera de producción. El propio rate limit de better-auth solo se activa en producción (valor por defecto de la librería).

## Reglas de negocio

- BR-IAM-008: el JWT dura 10 minutos y solo aporta `sub` y `sid` ([config](../../../app/src/modules/auth/config/better-auth.config.ts#L100)).
- BR-IAM-009: no hay auto-registro ([config](../../../app/src/modules/auth/config/better-auth.config.ts#L52)).
- BR-IAM-010: una cuenta no `ACTIVE` no puede abrir sesión por ninguna ruta ([config](../../../app/src/modules/auth/config/better-auth.config.ts#L119)).
- BR-IAM-011: la contraseña de login admite como máximo 128 caracteres ([schema](../../../app/src/modules/auth/schemas/login.schema.ts#L16)).
- BR-IAM-012: sin caché de sesión en cookie, el cierre revoca de inmediato ([config](../../../app/src/modules/auth/config/better-auth.config.ts#L71)).

## Componentes involucrados

`AuthController`, `createBetterAuth`, `mountBetterAuth`, `readAuthConfig`, `AuthModule.forRoot` ([módulo](../../../app/src/modules/auth/auth.module.ts#L42)), [`main.ts`](../../../app/src/main.ts) (`bodyParser: false`, better-auth se monta antes de los parsers).

## Seguridad

- Authn: contraseña y cookie de sesión. Authz: rutas públicas. Campos `role`, `status`, `iesId`, `studentId` con `input: false`.
- Abuso: **no hay bloqueo por intentos fallidos ni límite específico en `/api/v1/auth/login`**; la llamada `auth.api.signInEmail` no pasa por el rate limit de better-auth (F-IAM-004).
- `auth.api.*` no recibe `request`, así que better-auth no comprueba el `Origin`; las rutas también están exentas de CSRF (F-IAM-012).
- La respuesta de login incluye el token de sesión en el cuerpo (F-IAM-011).
- Auditoría: login, refresh y logout **no** se registran en la bitácora.

## Persistencia

Tablas `user`, `account`, `session`, `jwks` ([`schema.prisma`](../../../app/prisma/schema.prisma)), accedidas por better-auth con un `pg.Pool` propio (`AUTH_DB_POOL_MAX`). Lecturas: `user`, `account`, `jwks`. Escrituras: `session` (alta y baja), `jwks` (primera emisión).

## Diagramas

```mermaid
flowchart LR
  U(["Usuario"]) --> A["UC-001 Iniciar sesion"]
  U --> B["UC-002 Obtener token de acceso"]
  U --> C["UC-003 Cerrar sesion"]
```

```mermaid
sequenceDiagram
  participant C as Cliente
  participant N as AuthController
  participant B as BetterAuth
  participant D as PostgreSQL
  C->>N: POST /api/v1/auth/login
  N->>B: signInEmail
  B->>D: verifica user y account
  B->>D: inserta session si status ACTIVE
  B-->>C: 200 con cookie
  C->>N: POST /api/v1/auth/refresh
  N->>B: getToken
  B-->>C: JWT de 10 minutos
  C->>N: POST /api/v1/auth/logout
  N->>B: signOut
  B->>D: borra session
  N-->>C: 204
```

```mermaid
flowchart TD
  A["Login"] --> B{"Cuerpo valido"}
  B -- no --> E1["400"]
  B -- si --> C{"Credenciales correctas"}
  C -- no --> E2["401"]
  C -- si --> D{"Cuenta ACTIVE"}
  D -- no --> E3["401 ACCOUNT_INACTIVE"]
  D -- si --> F["Sesion creada"]
```

```mermaid
stateDiagram-v2
  [*] --> Activa : login
  Activa --> Cerrada : logout
  Activa --> Revocada : desactivacion
  Activa --> Vencida : expiracion
  Cerrada --> [*]
  Revocada --> [*]
  Vencida --> [*]
```

## Pruebas

- Existentes: [`auth.controller.spec.ts`](../../../app/src/modules/auth/controllers/auth.controller.spec.ts) (login, validación, refresh, me, logout), [`auth.integration.spec.ts`](../../../app/src/modules/auth/auth.integration.spec.ts), [`auth.config.spec.ts`](../../../app/src/modules/auth/config/auth.config.spec.ts), [`app.e2e-spec.ts`](../../../app/test/app.e2e-spec.ts) (prefijo y CSRF), [`users.e2e-spec.ts`](../../../app/test/users.e2e-spec.ts#L291) (cuenta inactiva).
- No cubierto: fuerza bruta, rutas nativas `/api/auth/*`, atributos de la cookie en producción, sesión vencida.
- Recomendado: pruebas de límite por IP y correo en login y de bloqueo de rutas nativas.

## Trazabilidad

| Comportamiento               | Archivo                                                                                  | Clase o función       | Evidencia                |
| ---------------------------- | ---------------------------------------------------------------------------------------- | --------------------- | ------------------------ |
| Login, refresh, logout       | [auth.controller.ts](../../../app/src/modules/auth/controllers/auth.controller.ts#L41)   | `AuthController`      | auth.controller.spec.ts  |
| Bloqueo de cuentas inactivas | [better-auth.config.ts](../../../app/src/modules/auth/config/better-auth.config.ts#L119) | `assertActiveAccount` | users.e2e-spec.ts        |
| Emisión de JWT               | [better-auth.config.ts](../../../app/src/modules/auth/config/better-auth.config.ts#L97)  | plugin `jwt`          | auth.integration.spec.ts |
