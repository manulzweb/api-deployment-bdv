# HU-14 — Autorreportes del estudiante (PBI 2051)

Estado: **implementada con persistencia real, sin publicar y sin cerrar**. Formularios y autorreportes se guardan y se leen en PostgreSQL, el beneficiario se lee con el servicio de HU-06 y el envío se audita en la misma transacción. Dos cosas impiden cerrarla: no hay fórmula de tendencia aprobada (el envío responde `501`) y el contrato de las rutas no está aprobado (la aplicación no las publica).

## 1. Objetivo y alcance

Implementar la sección F8 del diseño funcional: el estudiante responde el autorreporte una vez por ventana, el sistema calcula su tendencia y los administradores y operadores lo consultan.

| Requisito                    | Alcance de la PBI 2051 | Estado                                                                                                                        |
| ---------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| F8.1 Ventanas configurables  | Sí                     | Hecho sobre `selfReportWindows` de los periodos `OPEN` (persistidos por HU-05). Reglas de solape y de IES provisionales.      |
| F8.2 Envío único y resultado | Sí                     | Disponibilidad, formulario, validación, unicidad e historial hechos y probados en PostgreSQL. El envío responde `501` (F8.3). |
| F8.3 Tendencia y comparación | Sí                     | Bloqueado: no hay fórmula, pesos, umbrales ni regla de comparación.                                                           |
| F8.4 Alerta y riesgo         | Por confirmar          | Se publica `self-report.submitted` tras el commit; no hay consumidores (riesgo y alertas, F11).                               |
| F8.5 Consulta                | Sí (exportación no)    | Lista y detalle con filtros, paginación y alcance, probados en PostgreSQL. La exportación se propone fuera de HU-14 (F12).    |
| F8.6 Recordatorios           | Por confirmar          | Fuera de HU-14; el módulo `notifications` ya tiene el patrón (correo al abrir un periodo).                                    |

## 2. Arquitectura

```text
src/modules/self-reports/
├── self-reports.controller.ts     rutas propuestas (sin registrar)
├── self-reports.module.ts         no importado por AppModule
├── self-reports.types.ts          entidades, tendencias, escalas y evento
├── beneficiary-lookup.ts          puerto + BeneficiariesServiceLookup (HU-06)
├── trend-calculator.ts            puerto + adaptador pendiente (501)
├── dao/                           DAO abstractos, Prisma y esquemas Zod de las filas
├── dto/  mapper/  schemas/
├── rules/                         ventana, formulario, respuestas, elegibilidad, identidad, visibilidad
└── services/                      contexto, envío, consultas y lectura de reportes guardados
```

- Controlador → `SelfReportsService` / `SelfReportQueryService` → DAO y puertos abstractos.
- `SelfReportContextService` resuelve el estudiante desde la sesión, la ventana abierta (todas las páginas de `AcademicPeriodsService.findAll({ status: OPEN })`), el formulario aplicable y el beneficiario.
- Los servicios devuelven entidades; el controlador aplica `SelfReportMapper`.

Reutilizado de `develop`: `PrismaService`, `TenantPrismaService`, `TenantTransactionRunner` (`PrismaTenantTransactionRunner`), `PrismaAuditLogger`, `InProcessEventPublisher`, `AcademicPeriodsService`, `BeneficiariesService`, `ScopeService`, `pageResponseSchema`, las vistas consolidadas y `openapi-errors.ts`.

## 3. Modelo de datos (sin cambios en Prisma ni migraciones)

- `public.self_report_forms`: `id`, `version` (único, mayor que 0), `questions` (JSON), `active`, `createdAt`.
- `ies_<código>.self_reports`: `beneficiaryId`, `periodId`, `windowName` (50), `formId`, `answers` (JSON), `trend` (nulo permitido), `submittedAt`; único `(beneficiaryId, periodId, windowName)`; claves foráneas a `beneficiaries`, `public.academic_periods` y `public.self_report_forms`.
- `public.v_self_reports` y `public.v_beneficiaries`: vistas `UNION ALL` de todos los esquemas de IES, con `ies_id`.
- El dominio añade `iesId` para saber en qué esquema está cada fila; la API nunca expone nombres de esquema.

### Formato propuesto de `questions` (no aprobado)

```json
[{ "id": "q-1", "text": "…", "scale": "FREQUENCY", "required": true }]
```

- `scale`: `FREQUENCY` (`ALWAYS`, `FREQUENTLY`, `SOMETIMES`, `NEVER`) o `EMOJI` (`LEVEL_1` … `LEVEL_5`). Son etiquetas, no puntajes: su orden y su peso dependen de la fórmula.
- Límites técnicos: 1 a 100 preguntas, `id` de hasta 50 caracteres (`A-Z a-z 0-9 _ -`), texto de hasta 500, `id` únicos.
- Respuestas: `[{ "questionId": "q-1", "value": "SOMETIMES" }]`, como mucho 100.
- **Incompatibilidad con los seeders:** `prisma/seeds/01-public.sql` crea `sim-form-1` con `[{ "id", "text", "type": "text" }]` y `02-tenant.sql` guarda respuestas como objeto (`{ "mood": "…" }`). Con esos datos el formulario responde `409` y el detalle de un reporte simulado, `500`. No se modificaron los seeders: se alinean cuando exista el cuestionario oficial.

## 4. Contrato propuesto de la API (sin publicar)

Ninguna ruta está publicada y `docs/openapi.json` no cambia. Para publicarlas hay que añadir `SelfReportsController` a `controllers` del módulo, importar `SelfReportsModule` en `AppModule` y regenerar `docs/openapi.json`.

| Método | Ruta                                | Permiso            | Alcance                               | Éxito | Errores                      |
| ------ | ----------------------------------- | ------------------ | ------------------------------------- | ----- | ---------------------------- |
| GET    | `/api/v1/self-reports/availability` | `self-report:fill` | El estudiante de la sesión            | `200` | 401, 403, 404, 409           |
| GET    | `/api/v1/self-reports/form`         | `self-report:fill` | Ventana abierta                       | `200` | 401, 403, 404, 409           |
| POST   | `/api/v1/self-reports`              | `self-report:fill` | El estudiante de la sesión            | `201` | 400, 401, 403, 404, 409, 501 |
| GET    | `/api/v1/self-reports`              | `reports:view`     | Global, su IES o sus propios reportes | `200` | 400, 401, 403                |
| GET    | `/api/v1/self-reports/:id`          | `reports:view`     | Igual; fuera del alcance `404`        | `200` | 401, 403, 404                |

- Disponibilidad: `{ status: AVAILABLE | NO_OPEN_WINDOW | ALREADY_SUBMITTED | NOT_ELIGIBLE, window, submission }`. Si ya envió, `submission` trae solo `id`, `trend` y `submittedAt`, aunque su estado haya cambiado después del envío.
- Formulario: aplica las mismas comprobaciones que el envío (registro del estudiante `404`; estado no elegible o ventana ya respondida, `409`).
- Detalle: provisionalmente, `answers` solo llega al estudiante que respondió; para operadores, administradores y supervisores es `null` (metadatos y tendencia).
- Envío: `{ formId, answers }` estricto. Cualquier otro campo (`beneficiaryId`, `iesId`, `windowName`, `trend`, `score`…) responde `400`. Hoy responde `501` mientras no haya fórmula de tendencia.
- Lista: `page`, `limit` (máximo 100), `dateFrom`, `dateTo` (fecha sin hora = día completo en Colombia), `documentNumber` (exacto), `iesId`, `programId`. Respuesta `{ data, meta }` (`pageResponseSchema`); filas sin respuestas, la más reciente primero y luego por `id`.
- `reports:view` también lo tiene el Estudiante: el alcance lo limita a sus propios reportes, que son su historial.
- Swagger sigue las convenciones de AGENTS.md: el `401`, el `403` y el cuerpo `ApiError` de los `4xx` los añaden `openapi-errors.ts` y `@RequirePermission`. Los cuerpos exactos se comprueban en e2e con `test/support/self-report-error-bodies.ts`.
- **Choque con AGENTS.md §5:** `GET /self-reports/availability` y `GET /self-reports/form` ponen un nombre fijo donde va un id. Se mantienen porque el contrato no se cambia sin aprobación; ver la decisión pendiente F-1.

## 5. Reglas

- Ventana abierta: `startDate <= ahora <= endDate`. Las fechas sin hora del periodo ya se guardan como inicio y fin del día en Colombia (-05:00), así que el último día está abierto hasta las 23:59:59.999 hora de Colombia.
- Provisional: solo periodos `OPEN`; dos ventanas abiertas a la vez, o una abierta sin nombre o con más de 50 caracteres, responden `409`. Las ventanas son del periodo y valen para todas las IES.
- Provisional: una sola versión activa del formulario, con preguntas válidas. Si el estudiante respondió otra, `409` (no se califica con preguntas distintas).
- Provisional: solo los beneficiarios `ACTIVE` envían (`DEFERRED`, `SUSPENDED`, `BENEFIT_LOST`, `WITHDRAWN`, `GRADUATED` y `CONDONED` no).
- Orden del envío: identidad → ventana → formulario → respuestas → beneficiario y elegibilidad → duplicado → tendencia → transacción de la IES (inserción y bitácora) → evento.
- Orden de la disponibilidad: identidad → ventana → beneficiario → envío previo (`ALREADY_SUBMITTED`) → elegibilidad (`NOT_ELIGIBLE`) → `AVAILABLE`.
- La comprobación previa de duplicado solo da un mensaje temprano: la garantía es el índice único. Solo `DuplicateSelfReportError` (P2002 o `23505`) se convierte en `409`; una clave foránea rota u otro error se propagan.

## 6. Eventos

- `self-report.submitted` lleva `selfReportId`, `beneficiaryId`, `iesId`, `periodId`, `windowName`, `trend` y `submittedAt`; nunca respuestas.
- Se publica después de confirmar la transacción. La prueba de integración comprueba que, cuando el suscriptor lo recibe, otra conexión ya ve la fila.
- El bus es `InProcessEventPublisher` (en memoria). **No es una entrega garantizada:**
  - Persistencia y commit correctos, y falla un suscriptor: el bus registra el error y sigue; el cliente recibe `201`; el evento no se reintenta.
  - El proceso se cae entre el commit y la publicación: el reporte queda guardado y el evento se pierde.
  - No hay outbox ni reintentos en el repositorio; HU-14 no los crea (requiere aprobación).
- Hoy nadie consume el evento: ni riesgo ni alertas existen aún. Que se publique no cumple F8.4.

## 7. Seguridad y privacidad

- Estudiante e IES salen de `AuthUser.scope` (leído de la base de datos). Una cuenta `STUDENT` sin IES responde `409`.
- El beneficiario se pide a HU-06 con el usuario de la sesión; si la respuesta no coincide con el beneficiario y la IES de la cuenta, `404` y un registro sin ids.
- Ningún valor calculado (puntaje, tendencia, fecha) se acepta del cliente; los esquemas de entrada son `z.strictObject`.
- Privacidad provisional, cerrada por defecto (`rules/answer-visibility.ts`): solo el estudiante que respondió ve sus respuestas. El resto recibe `answers: null` en el detalle, y la lista nunca las incluye.
- Un estudiante se identifica por su beneficiario **y** su IES. Un `iesId` distinto en la consulta da una página vacía, y un reporte del mismo id en otra IES da `404`. Un operador que filtra por otra IES recibe una página vacía.
- Las consultas usan parámetros ligados (`Prisma.sql`); el documento se compara exacto, sin comodines. Las filas de las vistas se validan con Zod, sin conversiones de tipo.
- Una falla de base de datos responde un `500` genérico. Respuestas guardadas en otro formato: `500` genérico y un registro con solo el id del reporte.
- La bitácora (`public.audit_logs`) guarda usuario, rol, IES, beneficiario (`student_id`), `periodId`, `windowName` y `formId`; no guarda respuestas ni tendencia.

## 8. Persistencia

- `PrismaSelfReportFormDao` lee las versiones activas de `public.self_report_forms` y valida sus preguntas con Zod; una versión mal formada lanza `InvalidSelfReportFormError` y el servicio responde `409`.
- `PrismaSelfReportDao`:
  - Escribe y lee una ventana con el cliente del esquema de la IES de la sesión (`TenantPrismaService`), dentro de la transacción del servicio cuando la hay.
  - Lista y busca por id en todas las IES con `public.v_self_reports` unida a `public.v_beneficiaries` (documento, nombre y programa). Si las vistas aún no existen, la lista sale vacía.
  - Rendimiento: las vistas son `UNION ALL` de todos los esquemas, y PostgreSQL empuja los filtros a cada rama. El conteo es una segunda consulta. Con muchas IES y reportes harán falta índices por fecha en `self_reports` (no creados: requieren aprobación).
- `TenantTransactionRunner` confirma o deshace juntos el autorreporte y su bitácora: `PrismaAuditLogger` escribe en `public.audit_logs` con la conexión de la misma transacción.

## 9. Pruebas (15/12/2026)

| Tipo                        | Archivo                                 | Pruebas |
| --------------------------- | --------------------------------------- | ------: |
| Unitarias del módulo        | `src/modules/self-reports/**/*.spec.ts` |     161 |
| E2E (login y JWT reales)    | `test/self-reports.e2e-spec.ts`         |      21 |
| Integración (PostgreSQL 16) | `test/self-reports.integration-spec.ts` |      21 |

- La integración monta `SelfReportsModule` como lo enlaza la aplicación (DAO Prisma, lookup de HU-06, `TenantTransactionRunner`, `PrismaAuditLogger`, bus en memoria). Solo sustituye la calculadora de tendencia por un doble que devuelve una tendencia fija; no es la fórmula.
- Cubre formularios, esquema correcto de la IES, aislamiento, índice único, dos envíos concurrentes, rollback, bitácora persistente, evento tras el commit, versión del formulario conservada, consultas globales y restringidas e historial.
- El e2e corre sin PostgreSQL: monta las rutas propuestas sobre dobles y comprueba `401`, `403`, `400`, `404`, `409`, `501`, privacidad y aislamiento.
- Las pruebas usan ventanas explícitas y fechas fijas; no dependen del mes actual. Todos los datos son sintéticos.

## 10. Decisiones pendientes

**Product Owner**

- P-1: cuestionario oficial, tipos de pregunta y opciones (¿se adopta el formato propuesto de la sección 3?).
- P-2: fórmula de tendencia: valores, pesos y umbrales de `VERY_POSITIVE`, `POSITIVE`, `NEUTRAL` y `ON_ALERT`.
- P-3: mientras no haya fórmula, ¿se guarda el autorreporte con tendencia pendiente (`trend` admite nulo), se sigue bloqueando el envío (`501`, comportamiento actual) o se espera la fórmula?
- P-4: comparación con la ventana anterior y entre versiones distintas del formulario.
- P-5: ¿pueden enviar los beneficiarios no `ACTIVE`?
- P-6: ¿el personal (operador, administrador, supervisor) puede ver las respuestas individuales?

**Responsable de periodos académicos (HU-05)**

- W-1: ¿una ventana vale para todas las IES o puede variar por IES? ¿El cierre de un periodo para una IES cierra su ventana?
- W-2: identificador estable de la ventana (hoy el nombre, hasta 50 caracteres) y política ante ventanas superpuestas.

**Riesgo y alertas (F11)**

- R-1: consumidores de `self-report.submitted`, tratamiento de `ON_ALERT` y actualización del riesgo de bienestar.
- R-2: entrega del evento: ¿basta el bus en memoria o hace falta outbox o reintentos? ¿Quién responde por un evento perdido?

**Notificaciones**

- N-1: recordatorios al abrir y antes de cerrar la ventana, su programación y cómo evitar duplicados.

**Frontend y equipo**

- F-1: nombres de ruta conforme a AGENTS.md §5 (por ejemplo `GET /self-report-availability` y `GET /self-report-forms?active=true`) o conservar los propuestos.
- F-2: formato del cuestionario, presentación del resultado, respuestas con ventana cerrada, filtros, paginación y exportación.
- F-3: alinear los seeders simulados con el formato aprobado.
