# Cuentas de estudiante del beneficiario

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

## Identificación

- Casos de uso: [UC-050](../../use-cases/beneficiaries/UC-050-provision-student-account.md)
- Dominio: beneficiaries · Estado: **Implementado** (no tiene endpoints propios; no hay reenvío manual de invitación en este módulo)

## Objetivo

Mantener un usuario `STUDENT` por beneficiario, sin contraseña, e invitarle a elegirla.

## Actores

Sistema (disparado por el alta, la importación o la edición), estudiante (destinatario), servidor de correo.

## Precondiciones

Correo libre en `public."user"`.

## Disparador

Alta, fila importada o cambio de correo/nombre.

## Ruta feliz

1. Dentro de la transacción del alta se inserta el usuario: correo en minúsculas, rol `STUDENT`, estado activo, `emailVerified=false`, `iesId` y `studentId` = id del beneficiario; sin fila de contraseña ([`prisma-student-account.dao.ts:46-69`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L46)).
2. Tras el commit, `inviteAtCurrentEmail` entra en una cola de 2 tareas simultáneas ([`beneficiaries.service.ts:56`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L56), [`beneficiaries.service.ts:510-523`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L510), [`task-queue.ts:17-28`](../../../app/src/modules/beneficiaries/task-queue.ts#L17)).
3. Bloquea la fila del usuario con `FOR SHARE` (transacción de hasta 60 s); omite si no existe, ya tiene contraseña o el correo cambió ([`prisma-student-account.dao.ts:121-141`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L121)).
4. `PasswordLinkInvitation.send` guarda un token `reset-password:` válido 48 h y envía el enlace a `FRONTEND_URL` ([`password-link-invitation.ts:40-66`](../../../app/src/modules/users/password-link-invitation.ts#L40)).

## Flujos alternativos

- Cambio de correo: se borran tokens de restablecimiento y sesiones de la cuenta; se invita de nuevo si no tiene contraseña ([actualización](update.md)).
- Registro antiguo sin cuenta: la edición no crea una.

## Flujos de excepción

| Efecto                                                  | Condición                        | Origen                                                                                                                                                                                                            |
| ------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 409 `An account with this email is already registered.` | índice `user_email_key`          | [`prisma-student-account.dao.ts:152-157`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L152)                                                                                          |
| Solo log `Account invitation failed: ...`               | fallo de correo, token o bloqueo | [`beneficiaries.service.ts:519-522`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L519), [`password-link-invitation.ts:44-47`](../../../app/src/modules/users/password-link-invitation.ts#L44) |

## Postcondiciones

Cuenta creada; la invitación es de mejor esfuerzo y no queda registro persistente de su resultado.

## Contrato de API

No aplica: no expone rutas. El enlace lo consume `POST /api/v1/auth/reset-password` (dominio identity-access).

## Reglas de negocio

| ID         | Regla                                                                                             | Código                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| BR-BEN-008 | La cuenta se crea en la misma transacción, sin contraseña, con correo en minúsculas               | [`prisma-student-account.dao.ts:46-69`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L46) |
| BR-BEN-009 | La invitación solo sale al correo vigente, sin contraseña previa y con un máximo de 2 en paralelo | [`beneficiaries.service.ts:510-523`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L510)            |

## Componentes involucrados

[`beneficiaries.service.ts`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts), [`student-account.dao.ts`](../../../app/src/modules/beneficiaries/dao/student-account.dao.ts), [`prisma-student-account.dao.ts`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts), [`task-queue.ts`](../../../app/src/modules/beneficiaries/task-queue.ts), [`password-link-invitation.ts`](../../../app/src/modules/users/password-link-invitation.ts).

## Seguridad

No se maneja ninguna contraseña. El correo no se registra en logs. El enlace usa la URL configurada, no la cabecera `Origin`. La cuenta sigue activa aunque el beneficiario sea retirado (F-BEN-014).

## Persistencia

`public."user"`, `public.verification`, `public.session`, `public.account` (lectura). La cola vive en memoria del proceso: un reinicio pierde las invitaciones pendientes (F-BEN-005).

## Diagramas

```mermaid
flowchart LR
  S["Sistema"] --> U50(["UC-050 Provisionar cuenta e invitar"])
  U50 --> E["Estudiante"]
```

```mermaid
sequenceDiagram
  participant S as BeneficiariesService
  participant Q as TaskQueue
  participant DB as PostgreSQL
  participant M as Correo
  S->>Q: invitacion tras commit
  Q->>DB: usuario FOR SHARE
  Q->>DB: guardar token
  Q->>M: enviar enlace
  Q->>DB: liberar bloqueo
```

```mermaid
flowchart TD
  A["Turno en la cola"] --> B{"Cuenta sin contraseña y mismo correo?"}
  B -- no --> X["No enviar"]
  B -- sí --> C["Crear token y enviar"]
  C -- falla --> L["Solo log"]
```

## Pruebas

- Existentes: `beneficiaries.service.spec.ts` (invitación y revocación), `task-queue.spec.ts`, `beneficiaries.integration-spec.ts` (carreras con la invitación real).
- No cubiertos: pérdida de la cola al reiniciar; intercalado que exceda la concurrencia; SMTP lento frente al límite de 5 s de la edición.
- Recomendados: prueba de `TaskQueue` con `run` entre la liberación y el despertar.

## Trazabilidad

| Comportamiento          | Archivo                                                                                                               | Clase o función        | Evidencia   |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------- | ----------- |
| Alta de cuenta          | [`prisma-student-account.dao.ts:46-69`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L46) | `create`               | integración |
| Invitación bajo bloqueo | [`beneficiaries.service.ts:510-523`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L510)            | `inviteAtCurrentEmail` | integración |
| Token de 48 h           | [`password-link-invitation.ts:50-66`](../../../app/src/modules/users/password-link-invitation.ts#L50)                 | `createLink`           | integración |
