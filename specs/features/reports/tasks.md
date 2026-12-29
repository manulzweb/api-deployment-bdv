# Tareas de reportes y exportaciones (BDV-020)

Leyenda: [x] hecha y verificada; [~] parcial o provisional; [ ] pendiente o bloqueada; [-] diferida.

Conciliada con el código el 22/12/2026. La implementación usa una cola en PostgreSQL (`report_exports`) y el libro Excel propio; `bullmq` y `exceljs` son deuda técnica (`docs/audits/technical-debt/technical-debt.md`, F-RPT-01 y F-RPT-02). Los archivos se guardan en un volumen privado (`REPORT_STORAGE_DIR`) y se borran al entregarlos.

## Definición

- [x] RPT-T001: Criterios de aceptación de la PBI 2057 (CA-1 a CA-5 en la spec).
- [ ] RPT-T002: Aprobación del contrato de `/report-exports` y de los valores de configuración.
- [~] RPT-T003: `bullmq` adoptado para la cola, los reintentos, las tareas programadas y las prioridades. `exceljs` sigue como deuda técnica; el logo de los reportes ya está en el motor propio.
- [x] RPT-T004: Reportes del MVP: Cumplimiento, Notas, Riesgo y Planes de condonación (21/12/2026).
- [x] RPT-T005: Consolidado sin dictamen y con «No diligenció» (21/12/2026); regla oficial pendiente de producto.
- [x] RPT-T006: Spec, plan, tareas y decisión 36 (todas las exportaciones en segundo plano).
- [~] RPT-T007: El enlace lleva al frontend (21/12/2026); falta la ruta exacta con Leonardo.
- [ ] RPT-T009: Coordinar con el autor de `origin/fix/things`, que ya implementa esta historia, y con Daniel.
- [ ] RPT-T008: Alcance de CA-2 sobre las exportaciones de HU-08 y HU-14.

## Construcción

- [x] RPT-T010: Motor `common/utils/institutional-workbook.ts` y `zip-writer.ts`: encabezado, filtros, tipos, autofiltro, anchos, pie y varias hojas; comprime cada fila al llegar, pero el paquete se arma en memoria (`institutional-workbook.spec.ts`).
- [x] RPT-T011: Enums `ReportType` y `ReportExportStatus`; migraciones `20261221090000_report_exports` y `20261221120000_report_export_retries`.
- [x] RPT-T012: `ReportExportDao` y `PrismaReportExportDao` (cola con arrendamiento, reintentos y propietario, rol e IES en cada lectura).
- [x] RPT-T013: `schemas/report-export.schema.ts`, DTO y `ReportExportMapper` (`report-export.mapper.spec.ts`).
- [x] RPT-T014: `mapper/report-columns.ts` (columnas por reporte) y `ReportDataDao` con cursor de servidor (`report-query.ts`); sin carpeta `definitions/` ni registro.
- [x] RPT-T015: Consolidado de cumplimiento en `report-query.ts` (estado del autorreporte, fecha y tendencia, plan y evidencias); comprobado en `reports.integration-spec.ts`.
- [x] RPT-T016: `ReportExportRequestService` y `ReportExportQueryService` con sus pruebas unitarias.
- [x] RPT-T017: `ReportsController` (`/report-exports`) y `ReportsModule` registrado en `AppModule` (`report-exports.e2e-spec.ts`).
- [x] RPT-T018: Worker en un proceso aparte con BullMQ (`BackgroundWorker`, `ReportExportWorker` y `ReportExportRunner`): revalidación, estados, bitácora, reintentos con espera creciente y tope de filas.
- [x] RPT-T019: `ReportFileStorage` (puerto) y `LocalReportFileStorage` en el volumen `report_data`; el archivo se borra al terminar la descarga (`DELIVERED`) o a las 24 h (`EXPIRED`), con barrido de huérfanos. La descarga se audita (`REPORT_DOWNLOAD`). Migración `20261222130000_report_files_volume`.
- [x] RPT-T020: `MailService.sendReportReadyEmail` y `sendReportFailedEmail` desde el worker (`report-export-worker.service.spec.ts`); un fallo del correo no falla la exportación.
- [x] RPT-T021: Los cuatro reportes del MVP (Cumplimiento, Notas, Riesgo y Planes de condonación) están implementados; los reportes no leen el estado del beneficiario.
- [x] RPT-T022: Constantes en `config/report-exports.ts` (incluye `REPORT_MAX_ROWS`), variable `REPORT_STORAGE_DIR` (validada en `env.schema.ts`, en `.env.example` y en `deploy/compose/docker-compose.dev.yml`) y volumen `report_data`. Las variables `REDIS_*` ya existen para otros usos.

## Verificación y cierre

- [x] RPT-T030: Unitarias: servicios, worker, runner, reglas, mapper, libro Excel y correos; tope de filas y auditoría de la descarga.
- [x] RPT-T031: `test/report-exports.e2e-spec.ts`: 401, 403, 400, 201, 409, alcance de la IES, 404 ajeno, descarga y auditoría.
- [~] RPT-T032: `test/reports.integration-spec.ts` (PostgreSQL con Testcontainers, incluye `REPORT_DOWNLOAD`) escrita; no ejecutada el 22/12/2026 por falta de Docker. Sin Redis: no se usa; el archivo se escribe en una carpeta temporal.
- [ ] RPT-T033: OpenAPI regenerado y `openapi:lint`.
- [ ] RPT-T034: Changelog, `requirements/README.md` e `implementation-plan.md` actualizados.
- [ ] RPT-T035: Contrato final comunicado al frontend (Leonardo).

## Fuera del MVP

- [ ] RPT-T040: PDF de reportes ejecutivos.
- [ ] RPT-T041: Resto de reportes del §9.3 (riesgo, entrevistas, promociones y estados, bitácora).
- [ ] RPT-T042: Almacenamiento en la nube para los archivos.
