# Especificación de la API de Beca de tu Vida

## 1. General

- Ruta base: `/api/v1` (versionado por URI; `v1` por defecto).
- Excepción: las rutas de sesión y recuperación (`/auth/*`) no llevan prefijo ni versión.
- better-auth expone sus rutas propias en `/api/auth/*` (login, token, jwks).
- Tipo de contenido: `application/json`.
- Autenticación: `Authorization: Bearer <jwt>`.
- Documentación: Swagger en `/api/docs`; contrato en `docs/openapi.json`, que CI regenera y compara.
- Paginación: parámetros `page` (por defecto 1) y `limit` (por defecto 20, máximo 100).
- Campos desconocidos en el cuerpo: `400`.

### Códigos HTTP

- `200 OK`: consulta o actualización correcta.
- `201 Created`: recurso creado.
- `400 Bad Request`: entrada no válida.
- `401 Unauthorized`: sin JWT, JWT no válido o sesión cerrada.
- `403 Forbidden`: el rol no tiene el permiso.
- `404 Not Found`: no existe o está fuera del alcance del usuario.
- `409 Conflict`: duplicado o transición de estado no permitida.
- `429 Too Many Requests`: límite de peticiones superado.
- `501 Not Implemented`: ruta validada cuya persistencia está pendiente.

## 2. Sesión

| Método | Ruta            | Acceso      | Descripción                                     |
| ------ | --------------- | ----------- | ----------------------------------------------- |
| POST   | `/auth/login`   | Pública     | Inicia sesión; responde con la cookie de sesión |
| POST   | `/auth/refresh` | Cookie      | Emite un JWT de 10 minutos                      |
| POST   | `/auth/logout`  | Cookie      | Cierra la sesión                                |
| GET    | `/auth/me`      | Autenticado | Usuario actual con rol, alcance y permisos      |

### Login

```json
{ "email": "operator@ies-a.edu.co", "password": "SecurePassword123" }
```

Un `role` enviado en el cuerpo se ignora.

### Usuario actual

```json
{
  "id": "u1",
  "email": "operator@ies-a.edu.co",
  "name": "Operator A",
  "role": "IES_OPERATOR",
  "scope": { "type": "IES", "iesId": "ies-a" },
  "permissions": ["students:manage", "tracking-record:create"]
}
```

## 3. Recuperación de contraseña

| Método | Ruta                    | Acceso  | Descripción                                  |
| ------ | ----------------------- | ------- | -------------------------------------------- |
| POST   | `/auth/forgot-password` | Pública | Envía un enlace de un solo uso (15 minutos)  |
| POST   | `/auth/reset-password`  | Pública | Cambia la contraseña con el token del enlace |

La respuesta de `forgot-password` es la misma exista o no el correo.

## 4. IES

| Método | Ruta       | Permiso         | Descripción                                          |
| ------ | ---------- | --------------- | ---------------------------------------------------- |
| POST   | `/ies`     | `ies:configure` | Crea la IES en `DRAFT`                               |
| GET    | `/ies`     | autenticado     | Lista dentro del alcance; filtros `status`, `search` |
| GET    | `/ies/:id` | autenticado     | Detalle; `404` fuera del alcance                     |
| PATCH  | `/ies/:id` | `ies:configure` | Edita datos o estado; `reason` en la bitácora        |

```json
{
  "name": "Universidad del Atlántico",
  "taxId": "890102257-3",
  "contactInfo": {
    "contactName": "Ana",
    "email": "ana@ies.edu.co",
    "phone": "3001234567"
  }
}
```

Estados: `DRAFT`, `ACTIVE`, `INACTIVE`. Pasar a `ACTIVE` exige un modelo de calificación publicado (`409`).

## 5. Periodos académicos

| Método | Ruta                                                     | Permiso                                             | Descripción                             |
| ------ | -------------------------------------------------------- | --------------------------------------------------- | --------------------------------------- |
| POST   | `/academic-periods`                                      | `ies:configure`                                     | Crea el periodo en `SCHEDULED`          |
| GET    | `/academic-periods`                                      | autenticado                                         | Filtros `status`, `search` (código)     |
| GET    | `/academic-periods/:id`                                  | autenticado                                         | Detalle                                 |
| PATCH  | `/academic-periods/:id`                                  | `ies:configure`                                     | Edita; no acepta `status`               |
| POST   | `/academic-periods/:id/open`                             | `ies:configure`                                     | `SCHEDULED` → `OPEN`                    |
| POST   | `/academic-periods/:id/close`                            | `period-closure:approve`                            | `OPEN` → `CLOSED` para todas las IES    |
| POST   | `/academic-periods/:id/reopen`                           | `period:reopen`                                     | `CLOSED` → `OPEN`; `reason` obligatorio |
| POST   | `/academic-periods/:periodId/ies/:iesId/extend-deadline` | `ies:configure`                                     | Amplía el plazo de una IES              |
| POST   | `/academic-periods/:periodId/ies/:iesId/close`           | `period-closure:approve` o `period-closure:request` | Cierra el periodo para una IES          |

```json
{
  "code": "2027-01",
  "startDate": "2027-02-01",
  "endDate": "2027-06-30",
  "gradeDeadline": "2027-06-15",
  "gradeCutoffWindows": [
    { "cutoffOrder": 1, "startDate": "2027-03-01", "endDate": "2027-03-10" }
  ],
  "selfReportWindows": [
    { "name": "March", "startDate": "2027-03-01", "endDate": "2027-03-31" }
  ]
}
```

Reglas: `startDate < gradeDeadline <= endDate`; cada ventana empieza antes de terminar y cabe en el periodo.

## 6. Modelos de calificación

| Método | Ruta                                    | Permiso                              | Descripción                                             |
| ------ | --------------------------------------- | ------------------------------------ | ------------------------------------------------------- |
| GET    | `/grading-models/templates`             | `grading-model:configure`            | Plantillas M1–M4 y promedio                             |
| POST   | `/grading-models`                       | `grading-model:configure` (ADMIN)    | Crea el modelo con su versión 1 en `DRAFT`              |
| GET    | `/grading-models`                       | autenticado                          | Filtros `modelType`, `search`; resumen de versiones     |
| GET    | `/grading-models/:id`                   | autenticado                          | Detalle con el resumen de versiones                     |
| GET    | `/grading-model-versions/:id`           | autenticado                          | Versión completa: escala, reglas, componentes           |
| PATCH  | `/grading-model-versions/:id`           | `grading-model:configure` (ADMIN)    | Reemplaza el contenido de un `DRAFT`; `409` si no lo es |
| POST   | `/grading-model-versions/:id/publish`   | `grading-model:configure` (ADMIN)    | `DRAFT` → `PUBLISHED`; `400` con los problemas          |
| POST   | `/ies/:iesId/grading-model-assignments` | `grading-model:configure` + alcance  | Pone una versión publicada en vigor desde un periodo    |
| GET    | `/ies/:iesId/grading-model-assignments` | autenticado; `404` fuera del alcance | Asignaciones de la IES, la más reciente primero         |

```json
{
  "code": "CUTOFFS_3_WEIGHTED",
  "name": "3 weighted cutoffs",
  "modelType": "CUTOFFS",
  "scaleMin": 0,
  "scaleMax": 5,
  "decimals": 1,
  "passingGrade": 3,
  "riskThreshold": 3.3,
  "periodicity": "SEMIANNUAL",
  "cutoffConfig": { "gradeType": "WEIGHTED", "missingCutoffPolicy": "EXCLUDE" },
  "components": [
    { "name": "First cutoff", "weightPct": 30 },
    { "name": "Second cutoff", "weightPct": 30 },
    { "name": "Final cutoff", "weightPct": 40 }
  ]
}
```

Asignación: `{ "versionId": "…", "fromPeriodId": "…", "programId": null, "reason": null }`.

## 7. Beneficiarios

| Método | Ruta                        | Permiso           | Descripción                 |
| ------ | --------------------------- | ----------------- | --------------------------- |
| POST   | `/beneficiaries`            | `students:manage` | Alta individual             |
| GET    | `/beneficiaries`            | `students:manage` | Lista paginada con filtros  |
| GET    | `/beneficiaries/:id`        | `students:manage` | Detalle                     |
| PATCH  | `/beneficiaries/:id`        | `students:manage` | Edición parcial             |
| PATCH  | `/beneficiaries/:id/status` | `students:manage` | Cambio de estado con motivo |

Hoy validan la entrada y responden `501`: la persistencia está pendiente (ver `docs/hu-06-registro-administracion-beneficiarios.md`).

## 8. Bitácora

| Método | Ruta                        | Permiso          | Descripción                                                 |
| ------ | --------------------------- | ---------------- | ----------------------------------------------------------- |
| GET    | `/audit`                    | `audit-log:view` | Registros paginados dentro del alcance                      |
| GET    | `/audit/student/:studentId` | `audit-log:view` | Historial de un estudiante, del más reciente al más antiguo |

Filtros: `userId`, `iesId`, `action`, `entity`, `entityId`, `studentId`, `dateFrom`, `dateTo` (`dateFrom <= dateTo`).
