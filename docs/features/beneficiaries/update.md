# Actualización de datos y corrección de matrícula

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

## Identificación

- Dominio: beneficiaries · Estado: **Implementado**

## Objetivo

Modificar datos de contacto y personales; permitir a la Secretaría corregir programa o semestre con justificación.

## Actores

`ADMIN` e `IES_OPERATOR` (datos generales); solo `ADMIN` para `programId` y `currentSemester`.

## Precondiciones

Beneficiario accesible. No se comprueba su estado: se puede editar también uno retirado, graduado o condonado (F-BEN-013).

## Disparador

`PATCH /api/v1/beneficiaries/{id}`.

## Ruta feliz

1. Seguridad común y validación con `updateBeneficiarySchema` ([`update-beneficiary.schema.ts:5-35`](../../../app/src/modules/beneficiaries/schemas/update-beneficiary.schema.ts#L5)).
2. Se lee el beneficiario y se comprueba el alcance ([`beneficiary-update.service.ts:49`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L49)).
3. Si cambia matrícula: el rol debe ser `ADMIN` y el destino debe pasar la regla de programa ([`beneficiary-update.service.ts:51`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L51)).
4. Si cambia el correo (más que mayúsculas), debe estar libre ([`beneficiary-update.service.ts:55`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L55)).
5. Transacción de la IES: fila bloqueada con `FOR UPDATE` ([`prisma-beneficiary.dao.ts:117-132`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L117)); programa revalidado con `FOR SHARE` si aplica.
6. Se actualiza la fila; si el par programa/semestre resultante no es el validado, se revierte ([`beneficiary-update.service.ts:65`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L65)).
7. Se sincronizan nombre y correo de la cuenta; si el correo cambió se revocan enlaces y sesiones ([`beneficiary-update.service.ts:66`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L66)).
8. Auditoría `UPDATE` con valores anteriores y nuevos de los campos enviados y `reason` ([`beneficiary-update.service.ts:67`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L67)).
9. Commit; si el correo cambió y no hay contraseña, nueva invitación ([`beneficiary-update.service.ts:86`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L86)).
10. Responde `200`.

## Flujos alternativos

- Solo cambia mayúsculas del correo: no se revocan accesos.
- Beneficiario sin cuenta: la sincronización devuelve nulo y la edición continúa ([`prisma-student-account.dao.ts:102`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L102)).
- `reason` opcional en ediciones sin matrícula; se audita si llega.

## Flujos de excepción

| HTTP | Mensaje                                                                                                | Condición                                                                                              | Origen                                                                                                                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400  | `At least one field must be provided.` / `Enrollment corrections require a reason.` / errores de campo | cuerpo inválido                                                                                        | [`update-beneficiary.schema.ts:23-35`](../../../app/src/modules/beneficiaries/schemas/update-beneficiary.schema.ts#L23)                                                                                                          |
| 400  | `Semester N exceeds the program duration...`                                                           | semestre fuera de rango                                                                                | [`program-enrollment.ts:26`](../../../app/src/modules/beneficiaries/rules/program-enrollment.ts#L26)                                                                                                                             |
| 403  | `Only administrators can correct enrollment.`                                                          | no `ADMIN`                                                                                             | [`beneficiary-update.service.ts:142`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L142)                                                                                                        |
| 404  | ver [consulta](search-and-detail.md); `Program "<p>" does not exist in IES "<i>".`                     | inaccesible o programa ajeno                                                                           | [`beneficiary-access.service.ts:55`](../../../app/src/modules/beneficiaries/services/beneficiary-access.service.ts#L55)                                                                                                          |
| 409  | `Program "<p>" is inactive.`                                                                           | también al corregir solo el semestre                                                                   | [`program-enrollment.ts:25`](../../../app/src/modules/beneficiaries/rules/program-enrollment.ts#L25)                                                                                                                             |
| 409  | `Enrollment changed. Reload and retry.`                                                                | edición concurrente                                                                                    | [`beneficiary-update.service.ts:106`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L106)                                                                                                        |
| 409  | `An account with this email is already registered.`                                                    | correo en uso                                                                                          | [`student-accounts.service.ts:52`](../../../app/src/modules/beneficiaries/services/student-accounts.service.ts#L52)                                                                                                              |
| 409  | `IES "<id>" is not ready...`                                                                           | IES sin esquema                                                                                        | [`beneficiary-transactions.service.ts:13`](../../../app/src/modules/beneficiaries/services/beneficiary-transactions.service.ts#L13)                                                                                              |
| 500  | —                                                                                                      | posible si la fila de usuario está bloqueada por una invitación más de 5 s (F-BEN-003, no reproducido) | [`prisma-tenant-transaction-runner.ts`](../../../app/src/database/prisma-tenant-transaction-runner.ts), [`prisma-student-account.dao.ts:121-141`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L121) |

## Postcondiciones

Beneficiario, cuenta y auditoría consistentes, o sin cambios.

## Contrato de API

### PATCH /api/v1/beneficiaries/{id}

Cabeceras y cookies como en el [registro](registration.md#post-apiv1beneficiaries). `id` sin espacios laterales. Cuerpo estricto, todo opcional, al menos un campo distinto de `reason`:

| Campo                                                                | Restricciones                                 |
| -------------------------------------------------------------------- | --------------------------------------------- |
| `fullName`, `email`, `phone`, `sex`, `originSchool`, `admissionDate` | las del alta (sin valor por defecto en `sex`) |
| `programId`, `currentSemester`                                       | las del alta; exigen `reason`                 |
| `reason`                                                             | recortado, 1–500                              |

No se pueden cambiar `documentNumber`, `iesId`, `cohortYear`, `status` ni `id` (400 por campo desconocido).
Respuesta `200`: objeto beneficiario. Códigos: 200, 400, 401, 403, 404, 409, 429 (`docs/openapi.json` no declara el 409).

```json
{
  "currentSemester": 3,
  "programId": "program-demo",
  "reason": "Corrección de matrícula"
}
```

Respuesta: `{"id":"b-demo","programId":"program-demo","currentSemester":3,"status":"ACTIVE","...":"resto de campos"}`.

## Reglas de negocio

| ID         | Regla                                                                                    | Código                                                                                                                                                                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-BEN-015 | Documento, IES, cohorte y estado no se editan por esta ruta                              | [`update-beneficiary.schema.ts:5-22`](../../../app/src/modules/beneficiaries/schemas/update-beneficiary.schema.ts#L5)                                                                                                                             |
| BR-BEN-016 | Corregir matrícula exige `ADMIN` y motivo                                                | [`beneficiary-update.service.ts:51`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L51), [`update-beneficiary.schema.ts:30-35`](../../../app/src/modules/beneficiaries/schemas/update-beneficiary.schema.ts#L30)  |
| BR-BEN-017 | El destino de matrícula se revalida bajo bloqueo y no puede mezclarse con otra edición   | [`beneficiary-update.service.ts:64`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L64)                                                                                                                           |
| BR-BEN-018 | Cambiar el correo desverifica, revoca enlaces y sesiones y reinvita si no hay contraseña | [`beneficiary-update.service.ts:66`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L66), [`prisma-student-account.dao.ts:110-119`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L110) |
| BR-BEN-019 | Nombre y correo de la cuenta siguen al registro                                          | [`student-accounts.service.ts:52`](../../../app/src/modules/beneficiaries/services/student-accounts.service.ts#L52)                                                                                                                               |
| BR-BEN-020 | La auditoría guarda los valores leídos bajo bloqueo                                      | [`beneficiary-update.service.ts:59`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L59)                                                                                                                           |

Las correcciones no modifican fichas de seguimiento existentes: este módulo no escribe en ellas.

## Componentes involucrados

[`beneficiaries.controller.ts`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts), [`beneficiaries.service.ts`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts), [`prisma-beneficiary.dao.ts`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts), [`prisma-student-account.dao.ts`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts), [`password-link-invitation.ts`](../../../app/src/modules/users/password-link-invitation.ts).

## Seguridad

Cadena común a las rutas del dominio: middleware CSRF (cabecera `X-CSRF-Token` más cookies, obligatorio en `POST`/`PATCH`, [`csrf.ts:34-64`](../../../app/src/config/csrf.ts#L34); las únicas exenciones son health y rutas de auth, [`app.setup.ts`](../../../app/src/app.setup.ts)) → autenticación Bearer con sesión → límite de tasa de 100 peticiones por segundo por usuario o IP ([`throttle.ts:7`](../../../app/src/config/throttle.ts#L7)) → permiso (`@RequirePermission`, denegación por defecto) → validación Zod (`StandardSchemaValidationPipe`, [`app.setup.ts`](../../../app/src/app.setup.ts)) → alcance (`ScopeService`, [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts)) en el servicio.
La auditoría de `UPDATE` sí copia datos personales, a diferencia del alta (F-BEN-006).

## Persistencia

Escribe `<ies>.beneficiaries`, `public."user"`, `public.verification` y `public.session` (borrado), `public.audit_logs`. Transacción única; `FOR UPDATE` sobre beneficiario y usuario, `FOR SHARE` sobre programa. Dentro de la transacción se consulta `beneficiary_index` con otra conexión del pool (F-BEN-012).

## Pruebas

- Existentes: `beneficiaries.service.spec.ts`, `update-beneficiary.schema.spec.ts`, `beneficiaries.e2e-spec.ts` (corrección de matrícula, correo duplicado), `beneficiaries.integration-spec.ts` (ediciones concurrentes, revocación, rollback).
- No cubiertos: invitación lenta por encima de 5 s durante una edición; edición de registros en estados finales; 409 por programa inactivo al corregir.
- Recomendados: integración con correo retenido más de 5 s.

## Trazabilidad

| Comportamiento        | Archivo                                                                                                                  | Clase o función     | Evidencia   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------- | ----------- |
| Restricción a `ADMIN` | [`beneficiary-update.service.ts:51`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L51)  | `update`            | e2e         |
| Bloqueo y auditoría   | [`beneficiary-update.service.ts:59`](../../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L59)  | `update`            | integración |
| Revocación            | [`prisma-student-account.dao.ts:110-119`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L110) | `revokeCredentials` | integración |
