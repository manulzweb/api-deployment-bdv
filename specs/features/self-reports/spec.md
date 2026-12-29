# Especificación de autorreportes del estudiante (HU-14, PBI 2051)

Estado: implementada, persistente y publicada en la API (16/12/2026; revisada el 17/12/2026: versiones inmutables, puntajes ocultos al estudiante y exportación por versión). El administrador configura el cuestionario desde un banco de 26 preguntas, el estudiante responde una vez por ventana, el servidor calcula la tendencia con la puntuación de la versión y el personal consulta y exporta. Lo único sin aprobar es la **escala oficial** (puntajes y umbrales): sin ella, la disponibilidad responde `FORM_NOT_READY` y el envío `409`, nunca `501` ni una tendencia por defecto. En desarrollo y pruebas se usa una escala de **DEMOSTRACIÓN**, etiquetada como tal. Los componentes, la persistencia y las pruebas están en `plan.md`; los pendientes, en `tasks.md`.

## Requisitos confirmados (diseño funcional, F8, sección 9.3 y sección 11)

- F8.1: el formulario solo se habilita en las ventanas configuradas por el Administrador (`selfReportWindows` del periodo).
- F8.2: un autorreporte por periodo y ventana; si ya envió, se muestra el resultado y se bloquea. Se consulta por nombre o por fecha de envío dentro del intervalo de la ventana en el mismo periodo, IES y beneficiario. Los envíos se serializan dentro de la transacción. Si se cambian a la vez nombre e intervalo y se excluye la fecha del envío anterior, hace falta una identidad estable de ventana.
- F8.3: tendencia general (Muy positiva, Positiva, Neutra, En alerta), guardada con su fecha.
- F8.4: «En alerta» alimenta alertas y riesgo de bienestar (consumidores en F11).
- F8.5 y 9.3: Administrador y Operador consultan con filtros (fecha, documento, universidad, programa) y exportan (fecha, estudiante, tendencia, universidad, programa y respuestas). La bitácora registra cambios y exportaciones.
- Sección 11: solo el Estudiante diligencia (`self-report:fill`).
- HU-14: banco de 26 preguntas predefinidas; el Administrador habilita cualquier subconjunto; tipos de respuesta de frecuencia, intensidad, binaria y texto abierto.

## Alcance

| Requisito                      | Estado                                                                                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F8.1 Ventanas configurables    | Hecho sobre `selfReportWindows` de los periodos `OPEN` (HU-05).                                                                                          |
| F8.2 Envío único y resultado   | Hecho: disponibilidad con el formulario, validación, una fila por respuesta, unicidad por índice y resultado visible después.                            |
| F8.3 Tendencia                 | Calculador real y configurable: promedio de puntajes aplicables y bandas por versión. Falta aprobar la escala (ver «Escala propuesta») y la comparación. |
| F8.4 Alerta y riesgo           | Se publica `self-report.submitted` tras el commit, sin respuestas. Sin consumidores todavía (F11).                                                       |
| F8.5 Consulta y exportación    | Lista, filtros, detalle con respuestas y XLSX resumido y detallado.                                                                                      |
| F8.6 Recordatorios             | Fuera de HU-14 (notificaciones).                                                                                                                         |
| Configuración del cuestionario | Banco de 26 preguntas, selección libre por el administrador, versiones con historial y bitácora.                                                         |

## Modelo de datos

Migraciones aditivas, sin borrar ni reescribir datos:

- `prisma/migrations/20261216100000_self_report_question_bank` (`public`):
  - Enum `SelfReportResponseType` (`FREQUENCY`, `INTENSITY`, `BINARY`, `OPEN_TEXT`).
  - `self_report_questions`: `code` único (`Q01`…`Q26`), `text`, `response_type`, `required`, `scored`, `display_order` único y `condition_option_id` (pregunta condicionada). CHECK: una pregunta abierta no puntúa.
  - `self_report_options`: `label` (español), `value` (código), `score` (`DECIMAL(5,2)`, nulo hasta aprobar la escala, nunca negativo) y `display_order`. Únicos `(question_id, value)`, `(question_id, display_order)` y `(question_id, id)`.
  - `self_report_forms.trend_bands` (JSONB, nulo): bandas `[{ trend, minimum }]` de la versión.
  - Carga las 26 preguntas y sus opciones con `ON CONFLICT DO NOTHING`. Q18 («¿Qué tipo de apoyo?») es abierta, opcional, no puntúa y solo aparece si Q17 es «Sí».
- `prisma/tenant/migrations/20261216100000_self_report_answers` (cada IES):
  - `self_reports.answers` pasa a admitir nulo; las filas anteriores conservan su JSON.
  - `self_report_answers`: una fila por respuesta (`option_id` o `answer_text`, nunca ambos ni un texto en blanco), con único `(self_report_id, question_id)`.
  - Claves foráneas a `public.self_report_questions` y una compuesta, `(question_id, option_id)` → `public.self_report_options(question_id, id)`: la base rechaza una opción de otra pregunta.

| Tipo        | Opciones (`label` / `value`)                                                                         |
| ----------- | ---------------------------------------------------------------------------------------------------- |
| `FREQUENCY` | Siempre `ALWAYS`, Frecuentemente `FREQUENTLY`, A veces `SOMETIMES`, Rara vez `RARELY`, Nunca `NEVER` |
| `INTENSITY` | Mucho `A_LOT`, Bastante `QUITE_A_LOT`, Regular `FAIR`                                                |
| `BINARY`    | Sí `YES`, No `NO`                                                                                    |
| `OPEN_TEXT` | Texto de hasta 1000 caracteres                                                                       |

Versiones (`public.self_report_forms`): `questions` guarda una **copia inmutable** de cada pregunta habilitada, tal como estaba en el banco al publicar la versión: `questionId`, `code`, `text`, `responseType`, `required`, `scored`, `displayOrder`, `conditionOptionId` y sus opciones con `label`, `value`, `score` y `displayOrder`. Un cambio posterior del banco (texto o puntajes) no altera las versiones publicadas ni los autorreportes que las respondieron; para usarlo hay que publicar otra versión. No hizo falta migración: se reutiliza la columna JSON existente. La vigente es la activa con el número mayor. Crear una versión desactiva las demás sin borrarlas. Cada autorreporte conserva su `form_id`, y la clave foránea impide borrar una versión ya respondida. Las versiones del formato antiguo (`sim-form-1`) se leen como `legacy` y no se pueden responder.

## Contrato de la API

| Método | Ruta                                | Permiso                 | Alcance                        | Éxito                | Errores propios |
| ------ | ----------------------------------- | ----------------------- | ------------------------------ | -------------------- | --------------- |
| GET    | `/api/v1/self-report-questions`     | `self-report:configure` | Global                         | `200` `{data, meta}` | 400             |
| GET    | `/api/v1/self-report-questions/:id` | `self-report:configure` | Global                         | `200`                | 404             |
| GET    | `/api/v1/self-report-forms`         | `self-report:configure` | Global (`?active=true`)        | `200` `{data, meta}` | 400             |
| GET    | `/api/v1/self-report-forms/:id`     | `self-report:configure` | Global                         | `200`                | 404             |
| POST   | `/api/v1/self-report-forms`         | `self-report:configure` | Global                         | `201` + `Location`   | 400, 409        |
| GET    | `/api/v1/self-report-availability`  | `self-report:fill`      | El estudiante de la sesión     | `200`                | 404, 409        |
| POST   | `/api/v1/self-reports`              | `self-report:fill`      | El estudiante de la sesión     | `201` + `Location`   | 400, 404, 409   |
| GET    | `/api/v1/self-reports`              | `reports:view`          | Global, su IES o sus reportes  | `200` `{data, meta}` | 400             |
| GET    | `/api/v1/self-reports/:id`          | `reports:view`          | Igual; fuera del alcance `404` | `200`                | 404             |
| GET    | `/api/v1/self-report-exports`       | `export`                | Global o su IES                | `200` XLSX           | 400, 403        |

Todas responden también `401` sin sesión y `403` sin permiso (los documentan `openapi-errors.ts` y `@RequirePermission`).

- **Banco:** cada pregunta trae `responseType`, `required`, `scored`, `conditionOptionId` y sus opciones con `score`.
- **Versiones:** `answerable` (no es del formato antiguo) y `scoringComplete` (puede calcular tendencias). `POST { questionIds }` acepta cualquier subconjunto del banco, con al menos una pregunta y sin repetidas. El orden y el `required` salen del banco, y una pregunta condicionada exige su pregunta madre (`400`). La versión nueva guarda la copia de sus preguntas.
- **Puntuación:** el cuerpo admite `scoring: { optionScores: [{ optionId, score }], trendBands: [{ trend, minimum }] }`, opcional. `score` va de 0 a 999,99 con dos decimales; las bandas, de menor a mayor. Los puntajes se guardan también en el banco, en la misma transacción, y una opción que no se envía conserva el suyo. Si la versión resultante no puede calcular tendencias responde `400` y no guarda nada. Sin `scoring` se conservan los puntajes del banco y las bandas de la versión anterior.
- **Disponibilidad:** `{ status, window, form, submission }`, con `status` `AVAILABLE`, `NO_OPEN_WINDOW`, `ALREADY_SUBMITTED`, `NOT_ELIGIBLE` o `FORM_NOT_READY`. `form` solo llega con `AVAILABLE` y trae preguntas y opciones **sin puntajes**. `submission` trae solo `id`, `trend` y `submittedAt`.
- **Envío:** `{ formId, answers: [{ questionId, optionId } | { questionId, text }] }`, estricto: cualquier otro campo (`beneficiaryId`, `iesId`, `windowName`, `trend`, `score`…) responde `400`. Devuelve el autorreporte con sus respuestas.
- **Lista:** `page`, `limit` (máx. 100), `dateFrom`, `dateTo` (día completo en Colombia), `documentNumber` (exacto), `iesId` y `programId`. Las filas no traen respuestas; la más reciente va primero.
- **Detalle:** el administrador y el estudiante dueño reciben `form` (la versión respondida, con su copia de preguntas y opciones) y `answers`; el resto recibe `null`. El `form` tiene dos formas (`anyOf` en OpenAPI): el administrador recibe `scored` en cada pregunta y `score` en cada opción; el estudiante recibe la misma forma que en la disponibilidad, **sin** `scored` ni `score` (cambio de contrato autorizado el 17/12/2026). Las bandas no viajan en el detalle. `legacyAnswers` marca un reporte del formato antiguo.
- **Exportación:** mismos filtros que la lista, más `format=SUMMARY|DETAILED` (máximo 10 000 filas). El XLSX descargado lleva logo de la Alcaldía, título, fecha en Colombia, filtros y encabezados y tendencias en español.
  - `SUMMARY`: fecha (Colombia), estudiante, documento, tendencia, universidad y programa.
  - `DETAILED` (solo `ADMIN`): añade la versión y una columna por pregunta con la opción elegida o el texto, leídos de la versión que respondió cada estudiante.
  - Si una pregunta cambió de texto u opciones entre las versiones exportadas, cada variante tiene su propia columna, con sus versiones en el título (`Q01. Texto (v1)`, `Q01. Texto nuevo (v2)`); cada reporte llena solo la de su versión. Si las versiones la muestran igual (un cambio solo de puntajes no se ve), queda una sola columna, `Q01. Texto`.
  - Una celda que empieza como fórmula se guarda como texto.

## Reglas

- Ventana abierta: `startDate <= ahora <= endDate`, con fechas de Colombia. Solo cuentan los periodos `OPEN`; dos ventanas abiertas a la vez, o una sin nombre, responden `409`.
- Cada ventana debe estar contenida en marzo, junio, septiembre o diciembre según la hora de Colombia. Al crear o editar el calendario se exige nombre único de hasta 50 caracteres y se rechazan los solapamientos. Las ventanas antiguas fuera de esos meses quedan inhabilitadas.
- Elegibilidad provisional: solo envían los beneficiarios `ACTIVE`.
- Respuestas (`rules/self-report-answers.ts`): responde `400` con todos los problemas a la vez y sin copiar textos. Son problemas:
  - una pregunta fuera de la versión, o repetida;
  - una opción de otra pregunta;
  - una opción en una pregunta abierta, o un texto en una cerrada;
  - una pregunta condicionada respondida sin cumplir su condición;
  - una obligatoria visible sin responder.
- Si el estudiante respondió una versión que ya no es la vigente: `409`.
- Condicionales: Q18 se responde solo si Q17 es «Sí» (definido en el banco). El administrador no puede publicar Q18 sin Q17 (`400`). Una posible dependencia de Q16 («mejora tras recibir apoyo») respecto de Q15 («he recibido apoyo») **no está definida** en el diseño ni en `auto-reportes.xlsx` (en las respuestas de ejemplo todas las Q15 son «Sí»), así que no se implementó (decisión P-9).
- Unicidad por beneficiario, periodo y ventana, garantizada por el índice único: el envío concurrente que pierde responde `409`. Solo se traduce esa violación; un FK o un CHECK roto se propaga como `500`.
- Orden del envío: identidad → ventana → versión respondible → versión respondida → respuestas → beneficiario y elegibilidad → duplicado → tendencia → transacción de la IES (reporte, respuestas y bitácora) → evento.

### Cálculo de la tendencia (`rules/trend-scoring.ts`)

1. Cuentan las respuestas con opción de las preguntas `scored`. No cuentan las abiertas ni las opcionales sin responder.
2. Promedio = suma de los puntajes de esas respuestas / número de esas respuestas. Nunca se divide entre 16, entre 26 ni entre el total de preguntas.
3. La tendencia es la de la banda de mayor `minimum` que alcanza el promedio (el límite inferior se incluye). No hay redondeo.
4. Las preguntas inversas se expresan con sus puntajes (por ejemplo, «Sí» en Q17 puntúa bajo).
5. Si ninguna respuesta cuenta, la tendencia es `null`, nunca `NEUTRAL` por defecto.
6. Una puntuación incompleta lanza el error de dominio `SelfReportScoringIncompleteError`: la disponibilidad responde `FORM_NOT_READY` y el envío `409` («The self-report form is not ready: it needs an approved scoring.»). Es incompleta si:
   - no hay bandas;
   - hay bandas repetidas o no ascendentes;
   - una banda deja promedios posibles sin tendencia;
   - una pregunta que puntúa tiene opciones sin puntaje.

## Seguridad, privacidad y bitácora

- El estudiante y la IES salen de la sesión (de la base de datos). El beneficiario se lee con HU-06 y, si no coincide, responde `404`.
- Solo el `ADMIN` configura (`self-report:configure`); el permiso no se extendió a operadores ni supervisores.
- Solo el `ADMIN` y el estudiante dueño ven las respuestas individuales (lo del estudiante es provisional). El `DETAILED` es solo del `ADMIN`.
- El estudiante nunca recibe puntajes ni bandas: ni en la disponibilidad, ni en el detalle de su reporte (`canSeeScores`, solo `ADMIN`), ni en las rutas de configuración (`403`). El envío y la disponibilidad solo le devuelven la tendencia resultante.
- Bitácora (`public.audit_logs`):
  - Envío: `CREATE` de `self_reports` con periodo, ventana, versión y número de respuestas, en la misma transacción. No guarda respuestas ni tendencia.
  - Configuración: `CREATE` de `self_report_forms` con la versión anterior, las preguntas habilitadas y la puntuación enviada, en la misma transacción.
  - Exportación: `REPORT_EXPORT` con formato, filtros y número de filas, sin las filas.
- Las consultas usan parámetros ligados y las filas se validan con Zod. Un error de base de datos responde un `500` genérico.
- Un registro fuera del alcance del usuario responde `404`, nunca `403`.

## Compatibilidad con reportes anteriores

- Los autorreportes con respuestas en el JSON de `self_reports.answers` responden `legacyAnswers: true` y `answers: []`. Su JSON se conserva y no se sobrescribe.
- Verificado el 17/12/2026: el módulo nunca estuvo registrado en `develop` (antes de esta rama no había rutas para enviar autorreportes), así que esas filas solo pueden venir de los seeds. En la base local son 2400, todas sintéticas (`sim-…`) y de la versión `sim-form-1`.
- No hace falta otro cambio. Si apareciera un reporte real del formato antiguo, la estrategia propuesta (no implementada, cambia el contrato) es exponer su JSON tal cual en un campo de solo lectura para el `ADMIN`, sin inventar equivalencias con las preguntas del banco.
- Las versiones guardadas antes de la copia inmutable (`{ questionId, required }`, un formato que solo existió en esta rama sin publicar) se leen como `legacy`: no se reconstruyen con el banco actual porque no se puede saber qué puntajes tenían.

## Escala propuesta (requiere aprobación)

La escala de demostración de los seeders es la propuesta. **No es oficial** hasta que el Product Owner la apruebe.

- Puntajes de 0 a 4:
  - Frecuencia: Siempre 4, Frecuentemente 3, A veces 2, Rara vez 1, Nunca 0.
  - Intensidad: Mucho 4, Bastante 3, Regular 1.
  - Binaria: Sí 4, No 0.
- Pregunta inversa: Q17 («Siento que necesito más apoyo emocional…») puntúa Sí 0 y No 4.
- Q18 no puntúa.
- Bandas: `ON_ALERT` desde 0, `NEUTRAL` desde 1,5, `POSITIVE` desde 2,5 y `VERY_POSITIVE` desde 3,5.

- Solo se carga en desarrollo y pruebas: la cargan los seeds (`deploy/compose/docker-compose.dev.yml` los ejecuta solo con `NODE_ENV` `development` o `test`; la imagen de producción no trae seeds). La migración deja todos los puntajes en nulo.
- Los seeds solo rellenan puntajes nulos y solo ponen tendencia a sus reportes `sim-track-…` sin tendencia: no pisan una escala aprobada ni cambian tendencias guardadas (probado).

El administrador carga la escala oficial con `scoring` al publicar una versión (`POST /self-report-forms`): fija el puntaje de las opciones en el banco y las bandas de la versión. Las versiones anteriores conservan su copia. Los valores los tiene que aprobar el programa.

## Fuera de esta historia

- Recordatorios (F8.6).
- Motor de riesgo y alertas (F11): consumidores de `self-report.submitted`.
- Comparación con la ventana anterior (pendiente de regla).
- Una condición de Q16 sobre Q15 (no definida en el diseño ni en `auto-reportes.xlsx`).

## Decisiones (revisadas el 17/12/2026)

| Id   | Tema                                                      | Estado                         | Situación actual                                                                           |
| ---- | --------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------ |
| P-1  | Escala oficial de puntuación                              | Pendiente del Product Owner    | Escala de demostración solo en desarrollo y pruebas (ver «Escala propuesta»)               |
| P-1b | Umbrales oficiales de tendencia                           | Pendiente del Product Owner    | Bandas de demostración                                                                     |
| P-2  | Inclusión de «Nunca» en la frecuencia                     | Implementado provisionalmente  | El banco la incluye (F8.2); el enunciado de HU-14 lista cuatro opciones                    |
| P-3  | Puntaje de las binarias y preguntas inversas              | Pendiente del Product Owner    | Demostración: Sí 4 / No 0; Q17 inversa                                                     |
| P-9  | Condiciones: Q18 tras «Sí» en Q17; ¿Q16 tras «Sí» en Q15? | Q18 resuelto; Q16 pendiente PO | Q18 implementada; Q16 sin condición hasta que se defina                                    |
| P-4  | Preguntas obligatorias y que puntúan                      | Implementado provisionalmente  | Todas obligatorias y puntúan salvo Q18                                                     |
| P-5  | Comparación con la ventana anterior                       | Pendiente del Product Owner    | No implementada                                                                            |
| P-6  | Estados de beneficiario que pueden enviar                 | Implementado provisionalmente  | Solo `ACTIVE`                                                                              |
| P-7  | Respuestas para operadores y supervisores                 | Implementado provisionalmente  | Cerrado: solo el `ADMIN`; `DETAILED` solo `ADMIN`                                          |
| P-8  | Detalle del estudiante después del envío                  | Implementado provisionalmente  | Ve preguntas y respuestas, sin puntajes ni bandas                                          |
| W-1  | Ventanas por IES                                          | Dependencia de HU-05           | Las ventanas son del periodo, iguales para todas las IES                                   |
| W-2  | Efecto del cierre de periodos (también por IES)           | Dependencia de HU-05           | Solo cuentan los periodos `OPEN`; el cierre por IES no se consulta                         |
| R-1  | Consumidores de `self-report.submitted`                   | Dependencia de otra HU (F11)   | Se publica tras el commit; sin consumidores                                                |
| R-2  | Entrega confiable de eventos (outbox)                     | Fuera del alcance actual       | Bus en memoria; un evento perdido no se recupera                                           |
| N-1  | Recordatorios (F8.6)                                      | Fuera del alcance actual       | Notificaciones                                                                             |
| E-1  | Límite de exportaciones simultáneas                       | Fuera del alcance actual       | Solo el límite global de peticiones                                                        |
| D-1  | Contrato del detalle sin puntajes para el estudiante      | Resuelto (17/12/2026)          | `form` con dos formas (`anyOf`)                                                            |
| D-2  | Versiones inmutables                                      | Resuelto (17/12/2026)          | Copia en `self_report_forms.questions`, sin migración                                      |
| D-3  | Reportes del formato antiguo                              | Resuelto (17/12/2026)          | Solo sintéticos; se documenta la estrategia (ver «Compatibilidad con reportes anteriores») |

## Criterios de aceptación propuestos

- Sin sesión: `401`. Sin permiso: `403`. Fuera del alcance: `404`.
- El administrador lista el banco, habilita preguntas (`201` + `Location`) y consulta versiones; una selección inválida responde `400`.
- Fuera de ventana: `NO_OPEN_WINDOW`; el envío, `409`.
- Sin escala aprobada: `FORM_NOT_READY`; el envío, `409`.
- Envío válido: `201` + `Location`, con la tendencia calculada por el servidor y una fila por respuesta.
- Segundo envío en la misma ventana: `409`; la disponibilidad muestra el resultado (`ALREADY_SUBMITTED`).
- Lista con filtros, detalle con respuestas para el administrador y exportación XLSX resumida (y detallada para el administrador), auditada.
- El detalle del estudiante no trae puntajes ni bandas.
- Un autorreporte conserva las preguntas, opciones, puntajes y tendencia de su versión aunque cambie el banco.
