# API de apoyo al estudiante (autorreportes y bienestar)

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

Todas requieren JWT y sesión vigente. Las escrituras exigen `X-CSRF-Token`. Además puede responder 429 (límite de tasa) y 500.

| Método | Ruta                                                                             | Permiso                 | Códigos                           | Contrato                                                                                                                                             |
| ------ | -------------------------------------------------------------------------------- | ----------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/self-report-questions`                                                  | `self-report:configure` | 200, 400, 401, 403                | [Listar banco de preguntas](../features/student-support/self-report-forms.md#get-apiv1self-report-questions)                                         |
| GET    | `/api/v1/self-report-questions/{id}`                                             | `self-report:configure` | 200, 400, 401, 403, 404           | [Consultar pregunta](../features/student-support/self-report-forms.md#get-apiv1self-report-questionsid)                                              |
| GET    | `/api/v1/self-report-forms`                                                      | `self-report:configure` | 200, 400, 401, 403                | [Listar versiones](../features/student-support/self-report-forms.md#get-apiv1self-report-forms)                                                      |
| GET    | `/api/v1/self-report-forms/{id}`                                                 | `self-report:configure` | 200, 400, 401, 403, 404, 500      | [Consultar versión](../features/student-support/self-report-forms.md#get-apiv1self-report-formsid)                                                   |
| POST   | `/api/v1/self-report-forms`                                                      | `self-report:configure` | 201, 400, 401, 403, 409           | [Publicar versión](../features/student-support/self-report-forms.md#post-apiv1self-report-forms)                                                     |
| GET    | `/api/v1/self-report-availability`                                               | `self-report:fill`      | 200, 401, 403, 404, 409           | [Disponibilidad](../features/student-support/self-report-submission.md#get-apiv1self-report-availability)                                            |
| POST   | `/api/v1/self-reports`                                                           | `self-report:fill`      | 201, 400, 401, 403, 404, 409      | [Enviar autorreporte](../features/student-support/self-report-submission.md#post-apiv1self-reports)                                                  |
| GET    | `/api/v1/self-reports`                                                           | `reports:view`          | 200, 400, 401, 403, 409           | [Listar autorreportes](../features/student-support/self-report-queries.md#get-apiv1self-reports)                                                     |
| GET    | `/api/v1/self-reports/{id}`                                                      | `reports:view`          | 200, 400, 401, 403, 404, 409, 500 | [Detalle](../features/student-support/self-report-queries.md#get-apiv1self-reportsid)                                                                |
| GET    | `/api/v1/self-report-exports`                                                    | `export`                | 200, 400, 401, 403                | [Exportar XLSX](../features/student-support/self-report-export.md#get-apiv1self-report-exports)                                                      |
| GET    | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency`                | `wellbeing:view`        | 200, 400, 401, 403, 404           | [Consultar frecuencia](../features/student-support/wellbeing-frequency.md#get-apiv1tracking-recordstrackingrecordidwellbeing-frequency)              |
| PATCH  | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency`                | `ies:configure`         | 200, 400, 401, 403, 404, 409      | [Configurar frecuencia](../features/student-support/wellbeing-frequency.md#patch-apiv1tracking-recordstrackingrecordidwellbeing-frequency)           |
| GET    | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators`               | `wellbeing:view`        | 200, 400, 401, 403, 404           | [Listar indicadores](../features/student-support/wellbeing-indicators.md#get-apiv1tracking-recordstrackingrecordidwellbeing-indicators)              |
| POST   | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators`               | `wellbeing:record`      | 201, 400, 401, 403, 404, 409      | [Registrar indicador](../features/student-support/wellbeing-indicators.md#post-apiv1tracking-recordstrackingrecordidwellbeing-indicators)            |
| GET    | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}` | `wellbeing:view`        | 200, 400, 401, 403, 404           | [Ver indicador](../features/student-support/wellbeing-indicators.md#get-apiv1tracking-recordstrackingrecordidwellbeing-indicatorsindicatorid)        |
| PATCH  | `/api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}` | `wellbeing:record`      | 200, 400, 401, 403, 404, 409      | [Corregir indicador](../features/student-support/wellbeing-indicators.md#patch-apiv1tracking-recordstrackingrecordidwellbeing-indicatorsindicatorid) |
| GET    | `/api/v1/beneficiaries/{beneficiaryId}/wellbeing-indicators`                     | `wellbeing:view`        | 200, 400, 401, 403, 404           | [Historial de bienestar](../features/student-support/wellbeing-indicators.md#get-apiv1beneficiariesbeneficiaryidwellbeing-indicators)                |

## Errores comunes

| HTTP                      | Cuerpo                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| 400 (validación y reglas) | `{"statusCode":400,"error":"Bad Request","message":["..."]}`                                |
| 401                       | `{"statusCode":401,"message":"...","errorCode":"..."}`                                      |
| 403 (guarda)              | `{"statusCode":403,"message":"..."}`; si lo lanza un servicio incluye `"error":"Forbidden"` |
| 403 (CSRF)                | `{"statusCode":403,"code":"INVALID_CSRF_TOKEN","message":"Invalid or missing CSRF token"}`  |
| 404                       | `{"statusCode":404,"message":"..."}`, a veces con `"error":"Not Found"`                     |
| 409                       | `{"statusCode":409,"error":"Conflict","message":"..."}`                                     |
| 500                       | `{"statusCode":500,"message":"Internal server error"}` o mensaje genérico de la excepción   |

## Divergencias con docs/openapi.json

- `GET`/`PATCH` `wellbeing-frequency` no declaran 404, que el código sí devuelve.
- `GET` por id de preguntas, versiones y autorreportes no declaran 400 (la validación del id lo produce).
- `GET /self-reports` no declara 409 (estudiante sin IES).
