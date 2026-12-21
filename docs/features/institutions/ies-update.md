# Actualización y cambio de estado de IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor                                   |
| ------------ | --------------------------------------- |
| Casos de uso | UC-022                                  |
| Nombre       | Actualización y cambio de estado de IES |
| Dominio      | institutions                            |
| Estado       | Implementado                            |

## Objetivo

Editar datos, NIT, delegación del modelo de calificación y estado de una IES.

## Actores

ADMIN.

## Precondiciones

La IES existe.

## Disparador

`PATCH /api/v1/ies/{id}`.

## Ruta feliz

1. CSRF, autenticación, rate limit y `ies:configure` ([`ies.controller.ts:108`](../../../app/src/modules/ies/ies.controller.ts#L108)).
2. `updateIesSchema` (parcial de creación más `status` y `reason`) exige al menos un campo ([`update-ies.schema.ts:5`](../../../app/src/modules/ies/schemas/update-ies.schema.ts#L5)).
3. Transacción: lee la IES; si llega `taxId`, comprueba que esté libre; si cambia más que mayúsculas, comprueba que la carpeta actual no tenga archivos ([`ies.service.ts:101`](../../../app/src/modules/ies/ies.service.ts#L101)).
4. Si pasa a `ACTIVE`, exige `GradingModelAvailability.hasPublishedModel` ([`ies.service.ts:214`](../../../app/src/modules/ies/ies.service.ts#L214)), implementado como «existe una asignación de modelo para la IES» ([`grading-model-availability.adapter.ts:13`](../../../app/src/modules/grading-models/grading-model-availability.adapter.ts#L13)).
5. Actualiza y audita `UPDATE` o `STATUS_CHANGE` con `reason`, valores anterior y nuevo ([`ies.service.ts:138`](../../../app/src/modules/ies/ies.service.ts#L138)).
6. Si cambió el NIT, crea la carpeta nueva.
7. Responde `200`.

## Flujos alternativos

- `contactInfo: null` borra los datos de contacto; omitido los conserva (el objeto enviado reemplaza el anterior completo).
- NIT que solo cambia de mayúsculas: permitido aunque haya archivos.
- NIT antiguo que no puede nombrar carpeta: puede cambiarse ([`ies.service.ts:187`](../../../app/src/modules/ies/ies.service.ts#L187)).
- Si no está disponible el adaptador de modelos, `PendingGradingModelAvailability` responde siempre `false` ([`ies.module.ts:22`](../../../app/src/modules/ies/ies.module.ts#L22)).
- `DRAFT` o `INACTIVE` se aceptan desde cualquier estado sin más comprobaciones.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                                                              | Condición y origen                                                                                          |
| ---- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 400  | Lista de mensajes de validación Zod                                  | Entrada que no cumple `updateIesSchema` (incluye «At least one editable field must be provided.»)           |
| 401  | Unauthorized                                                         | Sin token o sesión inválida                                                                                 |
| 403  | Forbidden                                                            | El rol no tiene el permiso ([`ies.controller.ts:108`](../../../app/src/modules/ies/ies.controller.ts#L108)) |
| 403  | Invalid or missing CSRF token (`code: INVALID_CSRF_TOKEN`)           | Escritura sin token CSRF válido ([`csrf.ts:101`](../../../app/src/config/csrf.ts#L101))                     |
| 404  | IES "…" does not exist.                                              | [`ies.service.ts:163`](../../../app/src/modules/ies/ies.service.ts#L163)                                    |
| 409  | An IES with tax id "…" is already registered.                        | [`ies.service.ts:174`](../../../app/src/modules/ies/ies.service.ts#L174)                                    |
| 409  | The tax id of an IES cannot change once the IES stores files.        | [`ies.service.ts:190`](../../../app/src/modules/ies/ies.service.ts#L190)                                    |
| 409  | An IES cannot become ACTIVE without a PUBLISHED grading model.       | [`ies.service.ts:220`](../../../app/src/modules/ies/ies.service.ts#L220)                                    |
| 409  | The storage folder of tax id "…" already holds files of another IES. | [`ies.service.ts:207`](../../../app/src/modules/ies/ies.service.ts#L207)                                    |
| 429  | ThrottlerException: Too Many Requests                                | Se supera el límite de peticiones                                                                           |

## Postcondiciones

La IES queda actualizada y auditada. Una IES `INACTIVE` impide crear usuarios vinculados a ella ([`users.service.ts:193`](../../../app/src/modules/users/users.service.ts#L193)); este módulo no restringe el acceso de sus operadores existentes.

## Contrato de API

### `PATCH /api/v1/ies/{id}`

Headers: `Authorization: Bearer <token>`; en escrituras además `X-CSRF-Token: <token>` y las cookies CSRF firmadas (`csrf_client`, `csrf_token`; con prefijo `__Host-` en producción). Path `id` (1-100). Sin query.

| Campo                   | Tipo y restricciones Zod                                                                                                               | Obligatorio |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `name`                  | string, trim, 1-200                                                                                                                    | no          |
| `taxId`                 | string, se eliminan espacios, 1-30, `^[A-Za-z0-9][A-Za-z0-9.-]*$`, sin `..`                                                            | no          |
| `contactInfo`           | objeto estricto o `null`: `contactName` (1-150), `email` (email), `phone` (1-30), `address` (1-200), `website` (url), todos opcionales | no          |
| `delegatesGradingModel` | boolean                                                                                                                                | no          |
| `status`                | `DRAFT`, `ACTIVE`, `INACTIVE`                                                                                                          | no          |
| `reason`                | string 1-500 (trim) o `null`                                                                                                           | no          |

Solicitud:

```json
{ "status": "INACTIVE", "reason": "Convenio finalizado" }
```

Respuesta `200`: la IES con el mismo formato que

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

Códigos: 200, 400, 401, 403, 404, 409, 429.

## Reglas de negocio

- **BR-INS-01**: El NIT se normaliza sin espacios, admite solo letras, dígitos, puntos y guiones (sin `..`) y 1-30 caracteres ([`create-ies.schema.ts:19`](../../../app/src/modules/ies/schemas/create-ies.schema.ts#L19)).
- **BR-INS-02**: El NIT es único sin distinguir mayúsculas y se guarda en mayúsculas ([`ies.service.ts:167`](../../../app/src/modules/ies/ies.service.ts#L167)).
- **BR-INS-04**: La carpeta de almacenamiento (NIT en mayúsculas) se crea dentro de la transacción y se rechaza si ya contiene archivos ([`ies.service.ts:199`](../../../app/src/modules/ies/ies.service.ts#L199)).
- **BR-INS-05**: El NIT no puede cambiar (salvo mayúsculas) si la carpeta de la IES contiene archivos ([`ies.service.ts:184`](../../../app/src/modules/ies/ies.service.ts#L184)).
- **BR-INS-06**: Pasar a ACTIVE exige un modelo de calificación asignado a la IES ([`ies.service.ts:109`](../../../app/src/modules/ies/ies.service.ts#L109)).
- **BR-INS-09**: Toda modificación de IES exige al menos un campo además de `reason` ([`update-ies.schema.ts:11`](../../../app/src/modules/ies/schemas/update-ies.schema.ts#L11)).

## Componentes involucrados

`IesController`, `IesService`, `PrismaIesDao`, `GradingModelAvailability`, `IesFolders`, `AuditLogger`.

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: CSRF de doble envío (`X-CSRF-Token` y cookies firmadas; el middleware no exime rutas con Bearer: [`app.setup.ts:82`](../../../app/src/app.setup.ts#L82), [`csrf.ts:36`](../../../app/src/config/csrf.ts#L36)), autenticación (JWT + sesión), rate limit (100 peticiones por segundo por cuenta y ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)) y permiso `ies:configure` ([`index.ts:49`](../../../app/src/common/enums/index.ts#L49)). Deny-by-default: toda ruta declara permiso o `@Can.Anyone()`.
- **Autorización y permiso:** `ies:configure`.
- **Roles:** ADMIN.
- **Alcance:** Global.
- **Validaciones:** Zod estricto; reglas de NIT y activación.
- **Abuso:** Rate limit global.
- **Auditoría:** `UPDATE`/`STATUS_CHANGE`, con `reason` opcional, sin `sourceIp`.
- **Riesgos:** No hay matriz de transiciones de estado (F-INS-03) y `INACTIVE` tiene efecto limitado (F-INS-04). `reason` es opcional incluso al desactivar.

## Persistencia

`public.ies` (lectura, actualización), `public.audit_logs`, carpeta de almacenamiento. Transacción única; no hay bloqueo optimista, gana la última escritura.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["ADMIN"]
  A --> U0(["Editar datos de IES"])
  A --> U1(["Cambiar estado de IES"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor A as Admin
  participant S as IesService
  participant DB as PostgreSQL
  A->>S: PATCH /api/v1/ies/id
  S->>DB: leer IES
  S->>DB: comprobar modelo asignado
  S->>DB: actualizar
  S->>DB: auditar STATUS_CHANGE
  S-->>A: 200 IES
```

### Actividad

```mermaid
flowchart TD
  X["PATCH /ies/{id}"] --> E{"Existe"}
  E -- no --> N["404"]
  E -- si --> T{"NIT libre y no bloqueado"}
  T -- no --> C["409"]
  T -- si --> M{"Pasa a ACTIVE sin modelo"}
  M -- si --> C
  M -- no --> U["Actualizar y auditar"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> ACTIVE: con modelo asignado
  INACTIVE --> ACTIVE: con modelo asignado
  DRAFT --> INACTIVE
  ACTIVE --> INACTIVE
  ACTIVE --> DRAFT
  INACTIVE --> DRAFT
```

## Pruebas

**Existentes:** `ies.service.spec.ts` (bloqueo de NIT, NIT propio, contacto, activación), `ies.schemas.spec.ts`, `ies.e2e-spec.ts` (409 al activar sin modelo, 403 operador), `ies-periods.integration-spec.ts` (auditoría).

**No cubierto:** Transiciones a `DRAFT`, desactivación, cambio de NIT exitoso con carpeta nueva.

**Recomendadas:** Pruebas de la matriz de estados una vez definida.

## Trazabilidad

| Comportamiento        | Archivo                                                                  | Clase o función           | Evidencia          |
| --------------------- | ------------------------------------------------------------------------ | ------------------------- | ------------------ |
| Bloqueo de NIT        | [`ies.service.ts:184`](../../../app/src/modules/ies/ies.service.ts#L184) | `assertNitIsUnlocked`     | `folders.hasFiles` |
| Activación con modelo | [`ies.service.ts:214`](../../../app/src/modules/ies/ies.service.ts#L214) | `assertHasPublishedModel` | 409                |
| Acción de auditoría   | [`ies.service.ts:149`](../../../app/src/modules/ies/ies.service.ts#L149) | `applyChanges`            | compara `status`   |
