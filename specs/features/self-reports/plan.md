# Plan de autorreportes del estudiante (HU-14)

## Componentes

- Controladores: `SelfReportQuestionsController`, `SelfReportFormsController`, `SelfReportAvailabilityController`, `SelfReportsController` y `SelfReportExportsController`. El módulo está registrado en `AppModule`.
- Servicios:
  - `SelfReportFormCatalog`: lectura de versiones (cada una con la copia de sus preguntas).
  - `SelfReportFormsService`: banco y versiones, con bitácora.
  - `SelfReportContextService`: estudiante, ventana, versión respondible y beneficiario.
  - `SelfReportsService`: disponibilidad y envío.
  - `SelfReportQueryService` y `SelfReportExportService`.
- Reglas puras: `self-report-window.ts`, `form-configuration.ts`, `form-selection.ts`, `self-report-answers.ts`, `trend-scoring.ts`, `self-report-eligibility.ts`, `student-identity.ts` y `answer-visibility.ts`.
- DAO: `PrismaSelfReportQuestionDao`, `PrismaSelfReportFormDao` y `PrismaSelfReportDao` (esquema de la IES más las vistas `public.v_self_reports` y `public.v_beneficiaries`).
- Puerto: `SelfReportBeneficiaryLookup` → `BeneficiariesServiceLookup` (HU-06).
- Mappers: `SelfReportMapper`, `SelfReportFormMapper` y `SelfReportWorkbookMapper`, más `common/utils/xlsx-writer.ts`.

## Arquitectura

```text
src/modules/self-reports/
├── self-reports.module.ts                  registrado en AppModule
├── self-report-questions.controller.ts     banco (administrador)
├── self-report-forms.controller.ts         versiones (administrador)
├── self-report-availability.controller.ts  disponibilidad del estudiante
├── self-reports.controller.ts              envío, lista y detalle
├── self-report-exports.controller.ts       XLSX
├── self-reports.types.ts                   entidades, tipos de respuesta, tendencias y evento
├── beneficiary-lookup.ts                   puerto + BeneficiariesServiceLookup (HU-06)
├── dao/      banco, versiones y autorreportes (abstractos + Prisma) y esquemas de filas
├── dto/  mapper/  schemas/
├── rules/    ventana, configuración, respuestas, puntuación, elegibilidad,
│             identidad y visibilidad
└── services/ catálogo de versiones, configuración, contexto, envío, consultas y exportación
```

- Controladores → servicios → DAO y puertos abstractos. Los servicios devuelven entidades; los controladores aplican `SelfReportMapper`, `SelfReportFormMapper` o `SelfReportWorkbookMapper`.
- `SelfReportFormCatalog` lee las versiones (la vigente, una por id o varias) y convierte un JSON guardado ilegible en un `500` genérico. Cada versión ya trae la copia de sus preguntas: no se vuelve a leer el banco.
- La puntuación es una regla pura (`rules/trend-scoring.ts`), no un puerto: lee los puntajes guardados en las opciones y las bandas de la versión. Se eliminó el adaptador pendiente que respondía `501`.
- El XLSX lo escribe `src/common/utils/xlsx-writer.ts` (fflate, celdas de texto, protección contra fórmulas).

## Persistencia

- `PrismaSelfReportQuestionDao`: el banco con sus opciones, ordenado.
- `PrismaSelfReportFormDao`:
  - Lee la versión vigente, una por id o una página, y crea versiones con el número siguiente; un choque concurrente responde `409`.
  - Guarda la copia de las preguntas y la lee con Zod. Un JSON en otro formato (el antiguo de `sim-form-1`, o solo ids sin copia) es una versión `legacy`: se lee, no se responde y no se completa con el banco actual. Unas bandas inválidas dan un `500` genérico.
- `PrismaSelfReportDao`:
  - Crea el reporte y sus respuestas juntos en el esquema de la IES.
  - Lista y busca por id en todas las IES con `public.v_self_reports` y `public.v_beneficiaries`, trayendo el nombre de la IES y del programa en la misma consulta.
  - Lee las respuestas con **una consulta por IES**, nunca una por reporte.

## Eventos

- `self-report.submitted` lleva `selfReportId`, `beneficiaryId`, `iesId`, `periodId`, `windowName`, `trend` y `submittedAt`. Nunca lleva respuestas.
- Se publica después del commit. El bus es `InProcessEventPublisher` (en memoria, sin outbox ni reintentos): un evento perdido por una caída no se recupera. Todavía no hay consumidores.

## Exportación: verificaciones

- Celdas siempre de texto (`inlineStr`): los documentos conservan los ceros iniciales y un valor que empieza por `=`, `+`, `-`, `@`, tabulador o retorno se guarda con un apóstrofo delante, sin evaluarse.
- Cada fila usa la versión que respondió: el `DETAILED` lee la etiqueta de la opción con la copia de esa versión, nunca con la de otra. Una pregunta que cambió de texto u opciones entre versiones tiene una columna por variante, con sus versiones en el título. Probado con el XLSX generado: en las pruebas unitarias del mapper y en integración con PostgreSQL (dos versiones que cambian el texto de Q01 y la etiqueta de «Siempre»).
- Límite de 10 000 filas por exportación (`400` si se supera); el libro se arma en memoria. No hay un límite de exportaciones simultáneas: lo cubre solo el límite global de peticiones (pendiente E-1).
- Verificado el 17/12/2026 en local: el `DETAILED` de 3601 filas y 33 columnas abre en Microsoft Excel (automatización COM, solo lectura) y en openpyxl; los documentos son texto y no hay celdas con fórmula. LibreOffice no está instalado.

## Pruebas (17/12/2026)

| Tipo                        | Archivo                                 | Pruebas |
| --------------------------- | --------------------------------------- | ------: |
| Unitarias del módulo        | `src/modules/self-reports/**/*.spec.ts` |     256 |
| Unitarias del escritor XLSX | `src/common/utils/xlsx-writer.spec.ts`  |      13 |
| E2E (login y JWT reales)    | `test/self-reports.e2e-spec.ts`         |      38 |
| Integración (PostgreSQL 16) | `test/self-reports.integration-spec.ts` |      33 |
| Seeds (PostgreSQL 16)       | `test/seeds.integration-spec.ts`        |       7 |

- La integración monta `SelfReportsModule` tal como lo enlaza la aplicación, **sin sustituir nada**, sobre las migraciones reales (el banco lo carga la migración). Usa una escala **SINTÉTICA**, marcada como tal en la prueba.
- Qué cubre:
  - el banco de 26 preguntas y Q18 condicionada;
  - CHECKs y FKs: opción de otra pregunta, pregunta repetida, opción y texto juntos, texto en blanco, pregunta inexistente;
  - `FORM_NOT_READY` sin versión o sin escala, y la configuración auditada;
  - una versión publicada sin puntajes sigue sin poder responderse aunque el banco reciba la escala; hace falta publicar otra;
  - el envío con filas de respuesta, la tendencia, la bitácora y el evento tras el commit, sin respuestas;
  - duplicado, concurrencia y rollback del reporte y sus respuestas;
  - historial: cambiar texto y puntajes del banco y publicar otra versión no altera las preguntas, opciones, puntajes ni la tendencia de un reporte anterior; un reporte nuevo puntúa con su versión y el `DETAILED` exporta las dos versiones;
  - el detalle del estudiante sin puntajes;
  - reportes antiguos, consultas, alcance y exportación con una consulta por IES.
- Seeds: `sim-form-2` guarda su copia (26 preguntas, sin opciones que puntúen sin puntaje) y volver a ejecutarlos no cambia tendencias guardadas ni pisa un puntaje distinto del de demostración.
- El e2e monta los controladores reales sobre dobles y comprueba:
  - `401`, `403`, `400`, `404` y `409`;
  - `Location`, que el estudiante no reciba puntajes (tampoco en el detalle), `FORM_NOT_READY` y el XLSX;
  - que el módulo esté registrado en `AppModule`.

## Pasos

1. Tipos, esquemas Zod y mappers. ✅
2. Migraciones aditivas: banco, opciones, bandas y respuestas por IES. ✅
3. Reglas de ventana, configuración, respuestas, puntuación y elegibilidad. ✅ (elegibilidad y ventanas provisionales)
4. DAO Prisma probados contra PostgreSQL. ✅
5. Servicios de configuración, envío, consulta y exportación con bitácora y evento. ✅
6. Controladores, permiso `self-report:configure`, registro en `AppModule` y OpenAPI. ✅
7. Seeds de demostración idempotentes. ✅
8. Pruebas unitarias, e2e e integración, y verificación manual en Docker. ✅
9. Revisión del 17/12/2026: versiones con copia inmutable de sus preguntas y puntajes, y detalle del estudiante sin puntajes. ✅
10. Escala oficial de puntuación. ⛔ Pendiente de aprobación del Product Owner (propuesta en `spec.md`, «Escala propuesta»).
11. Comparación con la ventana anterior. ⛔ Pendiente de regla.
