# HU-14 — Autorreportes del estudiante (PBI 2051)

Estado: **parcialmente implementada y bloqueada**. La lógica del módulo está escrita y probada con dobles de prueba, pero no guarda ni lee autorreportes reales: faltan la persistencia por IES, la búsqueda del beneficiario y la fórmula de la tendencia. Las rutas son una propuesta y la aplicación no las publica.

## 1. Objetivo y alcance

Implementar la sección F8 del diseño funcional: el estudiante responde el autorreporte una vez por ventana, el sistema calcula su tendencia y los administradores y operadores lo consultan.

| Requisito                    | Estado                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| F8.1 Ventanas configurables  | Implementado sobre `selfReportWindows` de los periodos `OPEN` (periodos aún en memoria, HU-05). |
| F8.2 Envío único y resultado | Implementado y probado con dobles; en producción responde `501`.                                |
| F8.3 Tendencia y comparación | Bloqueado: no hay fórmula ni regla de comparación.                                              |
| F8.4 Alerta y riesgo         | Se publica `self-report.submitted` con la tendencia; no hay suscriptores.                       |
| F8.5 Consulta                | Lista y detalle con alcance; la exportación se propone fuera de HU-14.                          |
| F8.6 Recordatorios           | Fuera de HU-14 (por confirmar).                                                                 |

## 2. Arquitectura

```text
src/modules/self-reports/
├── self-reports.controller.ts     rutas propuestas (sin registrar)
├── self-reports.module.ts         no importado por AppModule
├── self-reports.types.ts          entidades, tendencias, escalas y evento
├── beneficiary-lookup.ts          puerto hacia HU-06 + adaptador pendiente (501)
├── trend-calculator.ts            puerto de la fórmula + adaptador pendiente (501)
├── dao/                           SelfReportDao, SelfReportFormDao y adaptadores pendientes (501)
├── dto/  mapper/  schemas/
├── rules/                         ventana, formulario, respuestas, elegibilidad
└── services/                      contexto, envío y consultas
```

- Controlador → `SelfReportsService` / `SelfReportQueryService` → DAO y puertos abstractos.
- `SelfReportContextService` resuelve el estudiante desde la sesión, la ventana abierta (con `AcademicPeriodsService.findAll({ status: OPEN })`), el formulario aplicable y el beneficiario.
- Los servicios devuelven entidades; el controlador aplica `SelfReportMapper`.

## 3. Modelo de datos (sin cambios en Prisma)

- `public.self_report_forms`: `id`, `version` (único), `questions` (JSON), `active`, `createdAt`.
- `ies_<código>.self_reports`: `beneficiaryId`, `periodId`, `windowName` (50), `formId`, `answers` (JSON), `trend` (nulo permitido), `submittedAt`; único `(beneficiaryId, periodId, windowName)`.
- El dominio añade `iesId` para saber en qué esquema está cada fila; la API nunca expone nombres de esquema.

### Formato propuesto de `questions` (no aprobado)

```json
[{ "id": "q-1", "text": "…", "scale": "FREQUENCY", "required": true }]
```

- `scale`: `FREQUENCY` (`ALWAYS`, `FREQUENTLY`, `SOMETIMES`, `NEVER`) o `EMOJI` (`LEVEL_1` … `LEVEL_5`). Son etiquetas, no puntajes: su orden y su peso dependen de la fórmula.
- Límites técnicos: 1 a 100 preguntas, `id` de hasta 50 caracteres (`A-Z a-z 0-9 _ -`), texto de hasta 500, `id` únicos.
- Respuestas: `[{ "questionId": "q-1", "value": "SOMETIMES" }]`, como mucho 100.

## 4. Contrato propuesto de la API

Ninguna ruta está publicada. Para publicarlas hay que añadir `SelfReportsController` a `controllers` del módulo, importar `SelfReportsModule` en `AppModule` y regenerar `docs/openapi.json`.

| Método | Ruta                                | Permiso            | Alcance                               | Éxito | Errores                      |
| ------ | ----------------------------------- | ------------------ | ------------------------------------- | ----- | ---------------------------- |
| GET    | `/api/v1/self-reports/availability` | `self-report:fill` | El estudiante de la sesión            | `200` | 401, 403, 404, 409, 501      |
| GET    | `/api/v1/self-reports/form`         | `self-report:fill` | Ventana abierta                       | `200` | 401, 403, 409, 501           |
| POST   | `/api/v1/self-reports`              | `self-report:fill` | El estudiante de la sesión            | `201` | 400, 401, 403, 404, 409, 501 |
| GET    | `/api/v1/self-reports`              | `reports:view`     | Global, su IES o sus propios reportes | `200` | 400, 401, 403, 501           |
| GET    | `/api/v1/self-reports/:id`          | `reports:view`     | Igual; fuera del alcance `404`        | `200` | 401, 403, 404, 501           |

- Disponibilidad: `{ status: AVAILABLE | NO_OPEN_WINDOW | ALREADY_SUBMITTED | NOT_ELIGIBLE, window, submission }`. Si ya envió, `submission` trae solo `id`, `trend` y `submittedAt`, aunque su estado haya cambiado después del envío.
- Formulario: aplica las mismas comprobaciones que el envío (registro del estudiante `404`; estado no elegible o ventana ya respondida, `409`).
- Detalle: provisionalmente, `answers` solo llega al estudiante que respondió; para operadores, administradores y supervisores es `null` (metadatos y tendencia).
- Envío: `{ formId, answers }` estricto. Cualquier otro campo (`beneficiaryId`, `iesId`, `windowName`, `trend`, `score`…) responde `400`.
- Lista: `page`, `limit` (máximo 100), `dateFrom`, `dateTo` (fecha sin hora = día completo en Colombia), `documentNumber`, `iesId`, `programId`. Filas sin respuestas, la más reciente primero y luego por `id`.
- `reports:view` también lo tiene el Estudiante: el alcance lo limita a sus propios reportes, nunca a la lista global.

Cuerpos de error comprobados por e2e (`schemas/self-report-error.schema.ts`):

| Código | Cuerpo                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------ |
| 400    | `{ message: string[], error: "Bad Request", statusCode: 400 }`                                   |
| 401    | `{ message, statusCode: 401, errorCode }`                                                        |
| 403    | `{ message, statusCode: 403 }`                                                                   |
| 404    | `{ message, statusCode: 404 }`; con `error: "Not Found"` cuando falta el registro del estudiante |
| 409    | `{ message, error: "Conflict", statusCode: 409 }`                                                |
| 501    | `{ message, error: "Not Implemented", statusCode: 501 }`                                         |

## 5. Reglas

- Ventana abierta: `startDate <= ahora <= endDate`. Las fechas sin hora del periodo ya se guardan como inicio y fin del día en Colombia (-05:00), así que el último día está abierto hasta las 23:59:59.999 hora de Colombia.
- Provisional: solo periodos `OPEN`; dos ventanas abiertas a la vez, o una abierta sin nombre o con más de 50 caracteres, responden `409`.
- Provisional: una sola versión activa del formulario. Si el estudiante respondió otra, `409` (no se califica con preguntas distintas).
- Provisional: solo los beneficiarios `ACTIVE` envían.
- Orden del envío: identidad → ventana → formulario → respuestas → beneficiario y elegibilidad → duplicado → tendencia → transacción (inserción y bitácora) → evento.
- Orden de la disponibilidad: identidad → ventana → beneficiario → envío previo (`ALREADY_SUBMITTED`) → elegibilidad (`NOT_ELIGIBLE`) → `AVAILABLE`.
- Solo `DuplicateSelfReportError` del DAO (índice único) se convierte en `409`; los demás errores se propagan.
- El evento se publica después de la transacción. Si falla, el error llega al cliente aunque el reporte y su bitácora quedaron guardados, y un reintento responde `409` (documentado en una prueba). El error no se descarta. `EventPublisher` está enlazado a `NoopEventPublisher`: **ninguna alerta se entrega hoy**. La política de entrega (confiable, reintentos, deduplicación) es la dependencia DEP-06.

## 6. Seguridad y privacidad

- Estudiante e IES salen de `AuthUser.scope` (leído de la base de datos). Una cuenta `STUDENT` sin IES responde `409`.
- Ningún valor calculado (puntaje, tendencia, fecha) se acepta del cliente.
- Privacidad provisional, cerrada por defecto (`rules/answer-visibility.ts`): solo el estudiante que respondió ve sus respuestas. El resto recibe `answers: null` en el detalle, y la lista nunca las incluye. La sección 9.3 menciona las respuestas en el reporte, pero el acceso del personal queda pendiente de aprobación.
- Un estudiante se identifica por su beneficiario **y** su IES (`rules/student-identity.ts`). `ScopeService.filterFor` le da solo `studentId`, así que la consulta añade la IES de la cuenta. Un `iesId` distinto en la consulta da una página vacía, y un reporte del mismo id en otra IES da `404`.
- `SelfReportContextService.beneficiaryOf` rechaza (con `404` y un log sin ids) una búsqueda que devuelva otro beneficiario u otra IES.
- Una falla de base de datos responde un `500` genérico (`Internal server error`), sin detalles.
- La bitácora del envío guarda `periodId`, `windowName` y `formId`; no guarda respuestas ni tendencia. `AuditLogger` sigue siendo Noop y `TransactionRunner` el de memoria: no hay atomicidad real.
- Los mensajes de error nombran preguntas y opciones, nunca texto libre. El DAO de formularios solo registra el id y el número de problemas.

## 7. Persistencia

- `SelfReportDao`, `SelfReportFormDao`, `SelfReportBeneficiaryLookup` y `SelfReportTrendCalculator` están enlazados a adaptadores pendientes que responden `501`.
- Hay un `PrismaSelfReportFormDao` escrito y probado contra PostgreSQL en Testcontainers (3 pruebas: versiones activas en orden, versión única y JSON inválido → 500). No está en el árbol de trabajo: `scripts/check-structure.sh` de `develop` prohíbe que un DAO importe `PrismaService`. La rama `feature/prisma-persistence-ies-periods` cambia esa regla; la copia está fuera del repositorio, en `Documents/HU-014-review/pendiente-persistencia-formularios/`.

## 8. Pruebas

- Unitarias del módulo: 151 (reglas, esquemas, mapper, servicios y adaptadores pendientes).
- E2E: 20 en `test/self-reports.e2e-spec.ts`: el cableado de producción con adaptadores pendientes y el contrato propuesto sobre dobles, con login y JWT reales.
- Datos sintéticos en `test/fixtures/self-reports.ts`; no son el cuestionario oficial.
- `TestApi.signInAsStudent` crea estudiantes con `studentId`.

## 9. Pendiente

Ver `specs/features/self-reports/tasks.md`. Decisiones abiertas: criterios de aceptación de la PBI 2051, cuestionario y formato oficiales, fórmula de tendencia, comparación con la ventana anterior, estados elegibles, política de versiones y de ventanas, quién ve las respuestas, contrato de la API, y dueños de exportación, recordatorios y alertas.
