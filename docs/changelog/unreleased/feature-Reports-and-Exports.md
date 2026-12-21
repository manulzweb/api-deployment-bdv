# feature/Reports-and-Exports

- Especificación de reportes y exportaciones (BDV-020) en `specs/features/reports/`: criterios de aceptación, contrato propuesto, segundo plano, formato institucional, consolidado de cumplimiento y tareas.
- Decisión 36: todas las exportaciones se generan en segundo plano y se avisa por correo con un enlace de descarga.
- Decisiones de producto de BDV-020: los cuatro reportes del MVP, el consolidado sin dictamen y el Excel en español (decisión 37).
- Módulo `reports` traído de `fix/things` (32d6caad): `POST/GET /report-exports`, `GET /report-exports/:id` y `GET /report-exports/:id/file`, la cola en PostgreSQL y la migración `report_exports`. Se registra en `AppModule`.
- CORS expone `Content-Disposition` y `Location` para que el navegador lea el nombre del archivo y la URL del recurso creado.
- Swagger: etiqueta `Reports` y descripción de las rutas de exportación; `docs/openapi.json` regenerado.
- Módulo `reports` reorganizado según `ai/AGENTS.md` sin cambiar el contrato: DAO abstractos (`ReportExportDao`, `ReportDataDao`) con implementación Prisma, servicios de petición, consulta, generación y worker, regla `canStillReceiveExport`, `ReportExportMapper`, enums `ReportType` y `ReportExportStatus`, constantes en `config/report-exports.ts` y correo con `MailService.sendReportReadyEmail`.
- Pruebas unitarias del módulo (servicios, regla, mapper y Excel) y del correo de reporte listo.
- Formato institucional común (`common/utils/institutional-workbook.ts`) para los reportes y la exportación de autorreportes: logo, título «Beca de tu Vida — <reporte>», fecha de generación y solicitante, filtros legibles en español (nombres en lugar de ids), encabezados con estilo, columnas tipadas (entero, decimal, porcentaje, fecha), anchos por columna, encabezado inmovilizado, autofiltro, títulos repetidos al imprimir y pie con solicitante y página. Más de 26 columnas soportadas.
- `ZipWriter` (`common/utils/zip-writer.ts`): el paquete se escribe con CRC y tamaños en la cabecera local y en el directorio central. El ZIP en streaming de fflate los dejaba inconsistentes y LibreOffice no abría los reportes (tampoco los traídos de `fix/things`).
- Columnas de los reportes (`reports/mapper/report-columns.ts`) y etiquetas en español de sexo, estado académico, tendencia, estado del plan y nivel y tendencia de riesgo (`common/utils/workbook-labels.ts`).
- Consolidado de cumplimiento: estado del autorreporte («Diligenciado» / «No diligenció»), fecha y tendencia del último autorreporte.
- Notas: modelo de calificación y versión, cortes, nota final y normalizada.
- Riesgo: nota estimada, porcentaje de cortes evaluados (por peso o por cantidad), materias perdidas, méritos, nivel general y tendencia, y nivel por dimensión (académico, bienestar, proyecto de vida y condonación).
- Planes de condonación: se quita «Objetivos» (ya no existe en `feature/hu-16-evidences-mvp`) y se agrega la versión del plan; «Observaciones» pasa a «Notas de revisión» para no confundirla con las observaciones del plan.
- `GET /self-report-exports` usa el formato institucional sin cambiar su contrato (ruta, filtros, formatos ni nombre del archivo): encabezados y tendencia en español, fecha de envío como fecha de Excel.
- Reintentos: migración `20261221120000_report_export_retries` (`attempts`, `available_at`); un fallo transitorio vuelve a la cola con espera creciente hasta `REPORT_MAX_ATTEMPTS`; si el solicitante perdió el acceso no se reintenta ni se le avisa. Las exportaciones abandonadas por caídas del worker se marcan `FAILED`.
- Correo de reporte fallido (`MailService.sendReportFailedEmail`). Los correos enlazan a la pantalla del frontend (`FRONTEND_URL` + `/reports/exports/:id`, provisional hasta que frontend confirme la ruta) y no a la API, que exige sesión.
