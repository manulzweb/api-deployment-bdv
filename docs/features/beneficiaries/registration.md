# Registro individual de beneficiarios

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

## Identificación

- Nombre: registro individual de un beneficiario · Dominio: beneficiaries · Estado: **Implementado** (persistencia Prisma, [`beneficiaries.module.ts:29-36`](../../../app/src/modules/beneficiaries/beneficiaries.module.ts#L29))

## Objetivo

Inscribir un becario en el esquema de su IES, con estado `ACTIVE`, historial inicial, cuenta de estudiante sin contraseña, auditoría e invitación por correo.

## Actores

`ADMIN` (cualquier IES) e `IES_OPERATOR` (solo su IES). Permiso `students:manage`. Actor secundario: servidor de correo.

## Precondiciones

Sesión válida y token CSRF. La IES existe, tiene esquema migrado y el programa pertenece a ella, está activo y admite el semestre.

## Disparador

`POST /api/v1/beneficiaries`. La importación masiva reutiliza el mismo método de servicio ([importación](bulk-import.md)).

## Ruta feliz

1. Se aplica la cadena de seguridad y se valida el cuerpo con `createBeneficiarySchema` ([`create-beneficiary.schema.ts:7-31`](../../../app/src/modules/beneficiaries/schemas/create-beneficiary.schema.ts#L7)).
2. `assertIesAccess`: la IES debe estar en el alcance ([`beneficiary-registration.service.ts:75`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L75)).
3. La IES existe y el programa es de esa IES, activo y con ese semestre ([`enrollment.service.ts:21`](../../../app/src/modules/beneficiaries/services/enrollment.service.ts#L21), [`program-enrollment.ts:16`](../../../app/src/modules/beneficiaries/rules/program-enrollment.ts#L16)).
4. La IES tiene esquema ([`beneficiary-registration.service.ts:86`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L86), [`prisma-beneficiary.dao.ts:148-161`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L148)).
5. El documento no está en `public.beneficiary_index` (todas las IES) ([`beneficiary-registration.service.ts:92`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L92)).
6. El correo no lo usa ninguna cuenta, sin distinguir mayúsculas ([`student-accounts.service.ts:23`](../../../app/src/modules/beneficiaries/services/student-accounts.service.ts#L23), [`prisma-student-account.dao.ts:143-148`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L143)).
7. Se abre la transacción del esquema de la IES y se relee el programa con `FOR SHARE` ([`beneficiary-registration.service.ts:56`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L56), [`prisma-beneficiary.dao.ts:134-146`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L134)).
8. Se inserta la fila en `beneficiaries` y la primera fila de historial (`previousStatus` nulo, motivo `Initial registration`, `effectiveDate` = `admissionDate`) ([`prisma-beneficiary.dao.ts:89-105`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L89)). El disparador de la base llena `beneficiary_index` ([`migration.sql:621-624`](../../../app/prisma/tenant/migrations/20261212190000_init/migration.sql#L621)).
9. Se crea la cuenta `STUDENT` ([cuentas de estudiante](student-accounts.md)) ([`beneficiary-registration.service.ts:58`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L58)).
10. Se escribe la auditoría `CREATE` en la misma transacción, sin datos personales ([`beneficiary-registration.service.ts:129`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L129), [`beneficiary-registration.service.ts:149`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L149)).
11. Tras el commit se encola la invitación sin esperarla ([`beneficiary-registration.service.ts:65`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L65)).
12. Responde `201` con el beneficiario y cabecera `Location`.

## Flujos alternativos

- `sex` omitido: se guarda `NOT_REPORTED` ([`create-beneficiary.schema.ts:16-18`](../../../app/src/modules/beneficiaries/schemas/create-beneficiary.schema.ts#L16)).
- La invitación falla: el registro se conserva; se deja un log y el estudiante puede pedir un enlace por recuperación de contraseña ([`student-invitations.service.ts:35`](../../../app/src/modules/beneficiaries/services/student-invitations.service.ts#L35), [`password-link-invitation.ts:40-47`](../../../app/src/modules/users/password-link-invitation.ts#L40)).

## Flujos de excepción

| HTTP | Mensaje                                                          | Condición                                                                        | Origen                                                                                                                                                                                                                                                  |
| ---- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400  | arreglo `campo: motivo`                                          | cuerpo inválido o campo desconocido                                              | [`create-beneficiary.schema.ts:7-31`](../../../app/src/modules/beneficiaries/schemas/create-beneficiary.schema.ts#L7)                                                                                                                                   |
| 400  | `Semester N exceeds the program duration of M semesters.`        | semestre mayor que la duración                                                   | [`beneficiary.errors.ts:36-42`](../../../app/src/modules/beneficiaries/beneficiary.errors.ts#L36)                                                                                                                                                       |
| 401  | —                                                                | sin sesión válida                                                                | guardia de autenticación                                                                                                                                                                                                                                |
| 403  | — / `Invalid or missing CSRF token`                              | sin `students:manage` / CSRF inválido                                            | [`beneficiaries.controller.ts:66`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts#L66), [`csrf.ts:103-117`](../../../app/src/config/csrf.ts#L103)                                                                                   |
| 404  | `Not Found`                                                      | IES fuera del alcance                                                            | [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts)                                                                                                                                                                           |
| 404  | `IES "<id>" does not exist.`                                     | IES inexistente                                                                  | [`enrollment.service.ts:22`](../../../app/src/modules/beneficiaries/services/enrollment.service.ts#L22)                                                                                                                                                 |
| 404  | `Program "<p>" does not exist in IES "<i>".`                     | programa inexistente o de otra IES                                               | [`program-enrollment.ts:20`](../../../app/src/modules/beneficiaries/rules/program-enrollment.ts#L20)                                                                                                                                                    |
| 409  | `Program "<p>" is inactive.`                                     | programa inactivo (también si se desactiva durante el registro)                  | [`program-enrollment.ts:25`](../../../app/src/modules/beneficiaries/rules/program-enrollment.ts#L25)                                                                                                                                                    |
| 409  | `IES "<id>" is not ready to register beneficiaries yet.`         | IES sin esquema migrado                                                          | [`beneficiary-transactions.service.ts:13`](../../../app/src/modules/beneficiaries/services/beneficiary-transactions.service.ts#L13)                                                                                                                     |
| 409  | `A beneficiary with this document number is already registered.` | documento repetido, incluido el choque concurrente con el índice único           | [`beneficiary-registration.service.ts:101`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L101), [`prisma-beneficiary.dao.ts:383-388`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L383) |
| 409  | `An account with this email is already registered.`              | correo en uso, incluido el choque concurrente                                    | [`student-accounts.service.ts:28`](../../../app/src/modules/beneficiaries/services/student-accounts.service.ts#L28)                                                                                                                                     |
| 429  | —                                                                | límite de tasa                                                                   | [`throttle.ts`](../../../app/src/config/throttle.ts)                                                                                                                                                                                                    |
| 500  | —                                                                | fallo de base de datos; la transacción revierte beneficiario, cuenta y auditoría | [`prisma-tenant-transaction-runner.ts`](../../../app/src/database/prisma-tenant-transaction-runner.ts)                                                                                                                                                  |

## Postcondiciones

Existen la fila del beneficiario, su historial inicial, la entrada del índice, el usuario `STUDENT` y la entrada de auditoría; o ninguna de ellas.

## Contrato de API

### POST /api/v1/beneficiaries

- Cabeceras: `Authorization: Bearer <token>`, `Content-Type: application/json`, `X-CSRF-Token`. Cookies: `csrf_client`, `csrf_token` (prefijo `__Host-` en producción). Sin parámetros de ruta ni query.
- Cuerpo (objeto estricto):

| Campo                | Tipo    | Restricciones                                       |
| -------------------- | ------- | --------------------------------------------------- |
| `fullName`           | string  | recortado, 1–150                                    |
| `documentNumber`     | string  | recortado, 1–30                                     |
| `email`              | string  | formato email, máx. 254                             |
| `phone`              | string  | `^\+?[0-9]{7,15}$`                                  |
| `sex`                | enum    | `FEMALE`, `MALE`, `OTHER`, `NOT_REPORTED` (defecto) |
| `originSchool`       | string  | recortado, 1–200                                    |
| `iesId`, `programId` | string  | recortado, no vacío                                 |
| `currentSemester`    | integer | ≥ 1                                                 |
| `admissionDate`      | string  | fecha ISO `YYYY-MM-DD`                              |
| `cohortYear`         | integer | 1900–9999                                           |

- Respuesta `201`: los campos anteriores más `id`, `status`, `createdAt`, `updatedAt` ([`beneficiary.mapper.ts:16-35`](../../../app/src/modules/beneficiaries/mapper/beneficiary.mapper.ts#L16)).
- Códigos: 201, 400, 401, 403, 404, 409, 429.

```json
{
  "fullName": "Estudiante Ficticio",
  "documentNumber": "0000000001",
  "email": "estudiante@example.com",
  "phone": "3000000000",
  "originSchool": "Colegio Ficticio",
  "iesId": "ies-demo",
  "programId": "program-demo",
  "currentSemester": 1,
  "admissionDate": "2026-08-01",
  "cohortYear": 2026
}
```

```json
{
  "id": "b-demo",
  "fullName": "Estudiante Ficticio",
  "documentNumber": "0000000001",
  "email": "estudiante@example.com",
  "phone": "3000000000",
  "sex": "NOT_REPORTED",
  "originSchool": "Colegio Ficticio",
  "iesId": "ies-demo",
  "programId": "program-demo",
  "currentSemester": 1,
  "admissionDate": "2026-08-01",
  "cohortYear": 2026,
  "status": "ACTIVE",
  "createdAt": "2026-12-21T10:00:00.000Z",
  "updatedAt": "2026-12-21T10:00:00.000Z"
}
```

## Reglas de negocio

| ID         | Regla                                                                         | Código                                                                                                                                                                                                                                              |
| ---------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-BEN-001 | Solo se registra en una IES del alcance del usuario                           | [`beneficiary-registration.service.ts:75`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L75)                                                                                                                 |
| BR-BEN-002 | El programa es de la IES, está activo y contiene el semestre                  | [`program-enrollment.ts:16`](../../../app/src/modules/beneficiaries/rules/program-enrollment.ts#L16)                                                                                                                                                |
| BR-BEN-003 | La IES debe tener esquema migrado                                             | [`beneficiary-registration.service.ts:86`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L86)                                                                                                                 |
| BR-BEN-004 | El documento es único entre todas las IES                                     | [`beneficiary-registration.service.ts:92`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L92), [`schema.prisma:649-663`](../../../app/prisma/schema.prisma#L649)                                              |
| BR-BEN-005 | El correo es único entre todas las cuentas, sin distinguir mayúsculas         | [`student-accounts.service.ts:23`](../../../app/src/modules/beneficiaries/services/student-accounts.service.ts#L23)                                                                                                                                 |
| BR-BEN-006 | Estado inicial `ACTIVE` con fila de historial                                 | [`beneficiary-registration.service.ts:27`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L27), [`prisma-beneficiary.dao.ts:93-102`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L93) |
| BR-BEN-007 | El programa se revalida bajo bloqueo compartido                               | [`beneficiary-registration.service.ts:56`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L56)                                                                                                                 |
| BR-BEN-010 | La auditoría del alta no copia nombre, documento, correo, teléfono ni colegio | [`beneficiary-registration.service.ts:149`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L149)                                                                                                               |

## Componentes involucrados

[`beneficiaries.controller.ts`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts), [`beneficiaries.service.ts`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts), [`prisma-beneficiary.dao.ts`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts), [`prisma-student-account.dao.ts`](../../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts), [`beneficiary.mapper.ts`](../../../app/src/modules/beneficiaries/mapper/beneficiary.mapper.ts), [`beneficiaries.module.ts`](../../../app/src/modules/beneficiaries/beneficiaries.module.ts); `IesService.exists` y `ProgramsService.findReference` mediante `ies-directory.ts` y `program-directory.ts`.

## Seguridad

Cadena común a las rutas del dominio: middleware CSRF (cabecera `X-CSRF-Token` más cookies, obligatorio en `POST`/`PATCH`, [`csrf.ts:34-64`](../../../app/src/config/csrf.ts#L34); las únicas exenciones son health y rutas de auth, [`app.setup.ts`](../../../app/src/app.setup.ts)) → autenticación Bearer con sesión → límite de tasa de 100 peticiones por segundo por usuario o IP ([`throttle.ts:7`](../../../app/src/config/throttle.ts#L7)) → permiso (`@RequirePermission`, denegación por defecto) → validación Zod (`StandardSchemaValidationPipe`, [`app.setup.ts`](../../../app/src/app.setup.ts)) → alcance (`ScopeService`, [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts)) en el servicio.
Roles con `students:manage`: `ADMIN`, `IES_OPERATOR` ([`index.ts`](../../../app/src/common/enums/index.ts)). El `iesId` llega del cliente, pero se contrasta con el alcance. Auditoría explícita en la transacción (no usa `AuditInterceptor`); no registra IP de origen ([`prisma-audit-logger.ts`](../../../app/src/database/prisma-audit-logger.ts)).
Riesgo: las respuestas 409 permiten a un operador saber si un documento o correo existe en **otra** IES o en cualquier cuenta (F-BEN-001).

## Persistencia

- Escribe: `<ies>.beneficiaries`, `<ies>.beneficiary_status_history`, `public.beneficiary_index` (disparador), `public."user"`, `public.audit_logs`.
- Lee: `public.ies`, `public.programs`, `public.beneficiary_index`, `public."user"`.
- Transacción única sobre el cliente del esquema de la IES; las comprobaciones previas van fuera de ella.
- Restricciones: índice único de documento en la IES y clave primaria del índice global; `user_email_key`; `CHECK` de semestre, cohorte y teléfono ([`migration.sql:572-574`](../../../app/prisma/tenant/migrations/20261212190000_init/migration.sql#L572)).
- Concurrencia: los índices únicos deciden las carreras; `FOR SHARE` sobre el programa.

## Pruebas

- Existentes: `beneficiaries.service.spec.ts` (reglas de alta, alcance, programa, duplicados, auditoría); `create-beneficiary.schema.spec.ts`; `beneficiaries.e2e-spec.ts` (HTTP con DAO en memoria); `beneficiaries.integration-spec.ts` (PostgreSQL: atomicidad, carreras de documento y correo, programa desactivado).
- No cubiertos: CSRF sobre estas rutas (el cliente de pruebas no lo configura), cabecera `Location`, fechas extremas o caracteres NUL.
- Recomendados: e2e con `configureSecurity`; casos de `admissionDate` límite.

## Trazabilidad

| Comportamiento          | Archivo                                                                                                                             | Clase o función                  | Evidencia   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ----------- |
| Endpoint y permiso      | [`beneficiaries.controller.ts:66-87`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts#L66)                       | `BeneficiariesController.create` | código      |
| Orden de comprobaciones | [`beneficiary-registration.service.ts:71`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L71) | `validateRegistration`           | código      |
| Escritura atómica       | [`beneficiary-registration.service.ts:56`](../../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L56) | `create`                         | integración |
| Historial inicial       | [`prisma-beneficiary.dao.ts:89-105`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L89)                      | `PrismaBeneficiaryDao.create`    | integración |
