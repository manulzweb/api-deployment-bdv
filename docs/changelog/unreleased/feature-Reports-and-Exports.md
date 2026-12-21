# feature/Reports-and-Exports

- Especificación de reportes y exportaciones (BDV-020) en `specs/features/reports/`: criterios de aceptación, contrato propuesto, segundo plano, formato institucional, consolidado de cumplimiento y tareas.
- Decisión 36: todas las exportaciones se generan en segundo plano y se avisa por correo con un enlace de descarga.
- Decisiones de producto de BDV-020: los cuatro reportes del MVP, el consolidado sin dictamen y el Excel en español (decisión 37).
- Módulo `reports` traído de `fix/things` (32d6caad): `POST/GET /report-exports`, `GET /report-exports/:id` y `GET /report-exports/:id/file`, la cola en PostgreSQL y la migración `report_exports`. Se registra en `AppModule`.
- CORS expone `Content-Disposition` y `Location` para que el navegador lea el nombre del archivo y la URL del recurso creado.
- Swagger: etiqueta `Reports` y descripción de las rutas de exportación; `docs/openapi.json` regenerado.
- Módulo `reports` reorganizado según `ai/AGENTS.md` sin cambiar el contrato: DAO abstractos (`ReportExportDao`, `ReportDataDao`) con implementación Prisma, servicios de petición, consulta, generación y worker, regla `canStillReceiveExport`, `ReportExportMapper`, enums `ReportType` y `ReportExportStatus`, constantes en `config/report-exports.ts` y correo con `MailService.sendReportReadyEmail`.
- Pruebas unitarias del módulo (servicios, regla, mapper y Excel) y del correo de reporte listo.
