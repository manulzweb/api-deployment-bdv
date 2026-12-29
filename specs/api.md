# Especificación de la API de Beca de tu Vida

## 1. General

- Ruta base: `/api/v1` (versionado por URI; `v1` por defecto).
- Excepciones: `/health` no lleva prefijo ni versión, y `/api/auth/*` es de better-auth (no la usa el frontend). El token CSRF se pide en `GET /api/v1/csrf-token`.
- better-auth expone sus rutas propias en `/api/auth/*` (login, token, jwks).
- Tipo de contenido: `application/json`.
- Autenticación: `Authorization: Bearer <jwt>`.
- Documentación: Swagger en `/api/docs`; contrato en `docs/api/openapi.json`, que CI regenera y compara.
- Paginación: parámetros `page` (por defecto 1) y `limit` (por defecto 20, máximo 100).
- Toda lista responde `{ data, meta }`, con `meta` = `{ page, limit, total, totalPages, hasNext, hasPrev }` (`pageResponseSchema` de `common/schemas/page.schema.ts`). También `/ies` y `/academic-periods`, que antes devolvían un arreglo.
- Campos desconocidos en el cuerpo: `400`.
- Nivel 2 de Richardson (sin HATEOAS): rutas con sustantivos en plural, verbos HTTP con su significado y códigos de estado coherentes. Los cambios de estado libres son `PATCH …/status`; los flujos con reglas de periodos son `POST …/<acción>`.
- Creación: `201` con la cabecera `Location` apuntando al recurso nuevo (`LocationHeaderInterceptor`).
- Errores: todo `4xx` responde `ApiError` = `{ statusCode, message, error?, errorCode? }`; `message` es una lista en los errores de validación. Toda ruta privada documenta `401`, y toda ruta con permiso, `403` (lo añade `@RequirePermission`). Fuera del alcance se responde `404`.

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

| Método | Ruta                                | Acceso      | Descripción                                        |
| ------ | ----------------------------------- | ----------- | -------------------------------------------------- |
| POST   | `/api/v1/auth/login`                | Pública     | Inicia sesión; responde con la cookie de sesión    |
| POST   | `/api/v1/auth/refresh`              | Cookie      | Emite un JWT de 10 minutos                         |
| POST   | `/api/v1/auth/logout`               | Cookie      | Cierra la sesión; responde `204` sin cuerpo        |
| GET    | `/api/v1/auth/me`                   | Autenticado | Usuario actual con rol, alcance y permisos         |
| GET    | `/api/v1/auth/sessions`             | Autenticado | Sesiones abiertas del usuario actual, sin el token |
| POST   | `/api/v1/auth/sessions/{id}/revoke` | Autenticado | Cierra una sesión propia; responde `204`           |
| POST   | `/api/v1/auth/logout-others`        | Autenticado | Cierra las demás sesiones propias y dice cuántas   |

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

| Método | Ruta                           | Acceso  | Descripción                                  |
| ------ | ------------------------------ | ------- | -------------------------------------------- |
| POST   | `/api/v1/auth/forgot-password` | Pública | Envía un enlace de un solo uso (15 minutos)  |
| POST   | `/api/v1/auth/reset-password`  | Pública | Cambia la contraseña con el token del enlace |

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

## 5. Programas académicos

| Método | Ruta                   | Permiso         | Descripción                                                                   |
| ------ | ---------------------- | --------------- | ----------------------------------------------------------------------------- |
| GET    | `/programs`            | autenticado     | Lista paginada; filtros `iesId`, `schedule`, `active`, `search`               |
| GET    | `/program-stats`       | autenticado     | Totales: `total`, `active`, `inactive`, `linkedBeneficiaries`; filtro `iesId` |
| GET    | `/programs/:id`        | autenticado     | Detalle con la IES y `beneficiaryCount`; `404` fuera del alcance              |
| POST   | `/programs`            | `ies:configure` | Crea el programa activo                                                       |
| PATCH  | `/programs/:id`        | `ies:configure` | Edita nombre, duración o jornada; `reason` en la bitácora                     |
| PATCH  | `/programs/:id/status` | `ies:configure` | Activa o desactiva (`{ "active": false, "reason": "..." }`)                   |

```json
{
  "iesId": "b2ee7544-b70e-4858-8dd7-9b66ec8ba4e3",
  "name": "Ingeniería de Sistemas",
  "durationSemesters": 10,
  "schedule": "DAY"
}
```

Jornadas: `DAY`, `NIGHT`, `MIXED`, `VIRTUAL`. No hay `DELETE`: un programa se desactiva.

## 6. Periodos académicos

| Método | Ruta                                                     | Permiso                  | Descripción                                                                                                                                               |
| ------ | -------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/academic-periods`                                      | `ies:configure`          | Crea el periodo en `SCHEDULED`                                                                                                                            |
| GET    | `/academic-periods`                                      | autenticado              | Filtros `status`, `search` (código)                                                                                                                       |
| GET    | `/academic-periods/:id`                                  | autenticado              | Detalle                                                                                                                                                   |
| PATCH  | `/academic-periods/:id`                                  | `ies:configure`          | Edita; no acepta `status`                                                                                                                                 |
| POST   | `/academic-periods/:id/open`                             | `ies:configure`          | `SCHEDULED` → `OPEN`                                                                                                                                      |
| POST   | `/academic-periods/:id/close`                            | `period-closure:approve` | `OPEN` → `CLOSED` para todas las IES                                                                                                                      |
| POST   | `/academic-periods/:id/reopen`                           | `period:reopen`          | `CLOSED` → `OPEN`; `reason` y `gradeDeadline` futuro obligatorios, `endDate` opcional                                                                     |
| GET    | `/academic-periods/:periodId/ies`                        | autenticado              | Ajustes por IES del periodo (prórroga, solicitud de cierre, cierre); el operador solo ve su IES; `?pendingClosure=true` lista las solicitudes por aprobar |
| GET    | `/academic-periods/:periodId/ies/:iesId`                 | autenticado              | Ajustes de una IES; `404` fuera del alcance o si aún no tiene ajustes                                                                                     |
| POST   | `/academic-periods/:periodId/ies/:iesId/extend-deadline` | `ies:configure`          | Amplía el plazo de una IES                                                                                                                                |
| POST   | `/academic-periods/:periodId/ies/:iesId/request-closure` | `period-closure:request` | El operador solicita el cierre de su IES                                                                                                                  |
| POST   | `/academic-periods/:periodId/ies/:iesId/close`           | `period-closure:approve` | Aprueba la solicitud y cierra la IES                                                                                                                      |
| POST   | `/academic-periods/:periodId/ies/:iesId/reject-closure`  | `period-closure:approve` | Rechaza la solicitud; `reason` obligatorio                                                                                                                |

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

## 7. Modelos de calificación

| Método | Ruta                                        | Permiso                              | Descripción                                                                                            |
| ------ | ------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| GET    | `/grading-model-templates`                  | `grading-model:configure`            | Plantillas M1–M4 y promedio; cada `body` sirve para `POST /grading-models`                             |
| POST   | `/grading-models`                           | `grading-model:configure` (ADMIN)    | Crea el modelo con su versión 1 en `DRAFT`; responde el modelo con `versions[0].id`                    |
| GET    | `/grading-models`                           | autenticado                          | Filtros `modelType`, `search` (código o nombre); cada modelo con el resumen de sus versiones           |
| GET    | `/grading-models/:id`                       | autenticado                          | Detalle con el resumen de versiones                                                                    |
| GET    | `/grading-model-versions/:id`               | autenticado                          | Versión completa: escala, configuración, componentes y reglas                                          |
| PATCH  | `/grading-model-versions/:id`               | `grading-model:configure` (ADMIN)    | Reemplaza el contenido de un `DRAFT`; `409` si no lo es                                                |
| POST   | `/grading-model-versions/:id/publish`       | `grading-model:configure` (ADMIN)    | `DRAFT` → `PUBLISHED`; `400` con la lista de problemas                                                 |
| POST   | `/ies/:iesId/grading-model-assignments`     | `grading-model:configure` + alcance  | Pone una versión publicada en vigor desde un periodo; `409` si el periodo o uno posterior está cerrado |
| GET    | `/ies/:iesId/grading-model-assignments`     | autenticado; `404` fuera del alcance | Asignaciones de la IES, la más reciente primero                                                        |
| GET    | `/ies/:iesId/grading-model-assignments/:id` | autenticado; `404` fuera del alcance | Detalle de una asignación                                                                              |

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

## 8. Beneficiarios

| Método | Ruta                        | Permiso           | Descripción                 |
| ------ | --------------------------- | ----------------- | --------------------------- |
| POST   | `/beneficiaries`            | `students:manage` | Alta individual             |
| GET    | `/beneficiaries`            | `students:manage` | Lista paginada con filtros  |
| GET    | `/beneficiaries/:id`        | `students:manage` | Detalle                     |
| PATCH  | `/beneficiaries/:id`        | `students:manage` | Edición parcial             |
| PATCH  | `/beneficiaries/:id/status` | `students:manage` | Cambio de estado con motivo |

`POST /beneficiaries/import` (`students:manage`): carga masiva por XLSX, campo `file`; responde `200` con el informe por fila. `POST /beneficiaries/import/validate` (`students:manage`) revisa el mismo archivo con las mismas reglas y responde `200` con las filas que la importación rechazaría, sin guardar nada. Detalle en `specs/features/beneficiaries/import.md`.

## 9. Seguimiento académico

| Método | Ruta                                                       | Permiso                                                             | Descripción                                                                                                                                             |
| ------ | ---------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/tracking-records`                                        | `tracking-record:create`, `tracking-record:review` o `reports:view` | Consolidado paginado (una fila por estudiante/periodo); filtros `periodId`, `iesId`, `programId`, `beneficiaryId`, `status`, `academicStatus`, `search` |
| POST   | `/tracking-records`                                        | `tracking-record:create`                                            | Crea la ficha en `OPEN` para un beneficiario `ACTIVE`; `201` con `Location`                                                                             |
| GET    | `/tracking-records/:id`                                    | `tracking-record:create`, `tracking-record:review` o `reports:view` | Detalle de la ficha con modelo vigente, cortes e inglés; `404` fuera del alcance                                                                        |
| GET    | `/beneficiaries/:beneficiaryId/tracking-records/:periodId` | `tracking-record:create`, `tracking-record:review` o `reports:view` | Obtiene la ficha del periodo; solo consulta (`404` si no existe, se crea con `POST /tracking-records`)                                                  |
| POST   | `/tracking-records/:id/cutoff-grades`                      | `tracking-record:create`                                            | Registra o actualiza un corte (`DRAFT` o `SUBMITTED`), recalcula notas y devuelve `warnings`                                                            |
| PATCH  | `/tracking-records/:id/cutoff-grades/:cutoffId`            | `tracking-record:create`                                            | Corrige un corte `SUBMITTED` con `correctionReason` obligatorio; guarda bitácora y recalcula                                                            |
| GET    | `/tracking-records/:id/cutoff-grades/:cutoffId/history`    | `tracking-record:create`, `tracking-record:review` o `reports:view` | Historial cronológico de creación y correcciones del corte (usuario, fecha, motivo y valor anterior/nuevo)                                              |
| PATCH  | `/tracking-records/:id/metrics`                            | `tracking-record:create`                                            | Actualiza asistencia, materias perdidas, méritos, observaciones, recomendaciones e inglés                                                               |
| POST   | `/tracking-records/:id/request-closure`                    | `tracking-record:create`                                            | Pasa `OPEN` / `CORRECTION_PENDING` → `CLOSURE_REQUESTED` con cortes completos y observaciones                                                           |
| POST   | `/tracking-records/:id/close`                              | `tracking-record:review`                                            | Pasa `CLOSURE_REQUESTED` → `CLOSED` y bloquea edición                                                                                                   |
| POST   | `/tracking-records/:id/return-for-correction`              | `tracking-record:review`                                            | Pasa `CLOSURE_REQUESTED` / `CLOSED` → `CORRECTION_PENDING` con `reason` obligatorio                                                                     |

### Bienestar y proyecto de vida (HU-12)

| Método | Ruta                                                                    | Permiso            | Descripción                                                                                                                |
| ------ | ----------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/tracking-records/:trackingRecordId/wellbeing-indicators`              | `wellbeing:view`   | Indicadores de la ficha, paginados, por dimensión e indicador                                                              |
| POST   | `/tracking-records/:trackingRecordId/wellbeing-indicators`              | `wellbeing:record` | Registra un indicador del catálogo con escala `LEVEL` o `NUMERIC` y observación opcional; `201` con `Location`             |
| GET    | `/tracking-records/:trackingRecordId/wellbeing-indicators/:indicatorId` | `wellbeing:view`   | Un indicador de la ficha; `404` fuera del alcance                                                                          |
| PATCH  | `/tracking-records/:trackingRecordId/wellbeing-indicators/:indicatorId` | `wellbeing:record` | Corrige valor (escala y valor juntos) u observación, con código de motivo opcional; el valor anterior queda en la bitácora |
| GET    | `/beneficiaries/:beneficiaryId/wellbeing-indicators`                    | `wellbeing:view`   | Historial del beneficiario; filtros `periodId`, `dimension`, `indicator`, `from`, `to`; más reciente primero               |

Detalle en `specs/features/wellbeing/spec.md`.

## 10. Promoción estudiantil

| Método | Ruta                                    | Permiso                                                         | Descripción                                                                                                                                                   |
| ------ | --------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/promotion-evaluations`                | `promotion:run`                                                 | Evalúa reglas de promoción de un periodo/IES cerrado (`409` si sigue abierto)                                                                                 |
| GET    | `/promotion-evaluations`                | `promotion:run`, `promotion:approve-exception` o `reports:view` | Lista paginada de evaluaciones dentro del alcance institucional                                                                                               |
| GET    | `/promotion-evaluations/:id`            | `promotion:run`, `promotion:approve-exception` o `reports:view` | Detalle de evaluación con reglas evaluadas y contexto académico                                                                                               |
| PATCH  | `/promotion-evaluations/:id/adjustment` | `promotion:run`                                                 | Ajuste manual de `effectiveClassification` con `reason` obligatorio antes de ejecutar (`409` si ya fue promovido)                                             |
| POST   | `/promotion-exceptions`                 | `promotion:run`                                                 | Crea solicitud de excepción en `PENDING` para evaluaciones no `ELIGIBLE` (`201`)                                                                              |
| GET    | `/promotion-exceptions`                 | `promotion:run`, `promotion:approve-exception` o `reports:view` | Lista paginada de excepciones dentro del alcance institucional                                                                                                |
| GET    | `/promotion-exceptions/:id`             | `promotion:run`, `promotion:approve-exception` o `reports:view` | Detalle de solicitud de excepción                                                                                                                             |
| POST   | `/promotion-exceptions/:id/approve`     | `promotion:approve-exception` (`ADMIN`)                         | Aprueba excepción `PENDING` → `APPROVED`                                                                                                                      |
| POST   | `/promotion-exceptions/:id/reject`      | `promotion:approve-exception` (`ADMIN`)                         | Rechaza excepción `PENDING` → `REJECTED` con `reason` obligatorio                                                                                             |
| POST   | `/promotions/execute`                   | `promotion:run`                                                 | Ejecuta promoción individual o masiva, avanza semestre o gradúa y abre ficha siguiente si hay periodo `OPEN`; `409` si el semestre cambió desde la evaluación |
| GET    | `/promotions`                           | `promotion:run`, `promotion:approve-exception` o `reports:view` | Historial paginado de promociones ejecutadas (el estudiante ve únicamente su propio historial)                                                                |
| GET    | `/promotions/:id`                       | `promotion:run`, `promotion:approve-exception` o `reports:view` | Detalle de promoción ejecutada                                                                                                                                |

## 11. Bitácora

| Método | Ruta             | Permiso          | Descripción                                                                            |
| ------ | ---------------- | ---------------- | -------------------------------------------------------------------------------------- |
| GET    | `/audit-entries` | `audit-log:view` | Registros paginados dentro del alcance; el historial de un estudiante es `?studentId=` |

Filtros: `userId`, `iesId`, `action`, `entity`, `entityId`, `studentId`, `dateFrom`, `dateTo` (`dateFrom <= dateTo`).

## 12. Estado del servicio

| Método | Ruta      | Acceso  | Descripción                                           |
| ------ | --------- | ------- | ----------------------------------------------------- |
| GET    | `/health` | Pública | `200` con `{ "status": "ok" }` si el proceso responde |

No consulta PostgreSQL ni Redis, para que una caída de la base no haga reiniciar una API sana. Para comprobar la base, usa `pg_isready`, como el healthcheck de `db` en `deploy/compose/docker-compose.dev.yml`.
