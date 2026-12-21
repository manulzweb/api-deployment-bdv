# Tareas de reportes y exportaciones (BDV-020)

Leyenda: [x] hecha y verificada; [~] parcial o provisional; [ ] pendiente o bloqueada.

## Definición

- [x] RPT-T001: Criterios de aceptación de la PBI 2057 (CA-1 a CA-5 en la spec).
- [ ] RPT-T002: Aprobación del contrato de `/report-exports` y de los valores de configuración.
- [ ] RPT-T003: Aprobación de `bullmq` y `exceljs`, y del logo de los reportes.
- [x] RPT-T004: Reportes del MVP: Cumplimiento, Notas, Riesgo y Planes de condonación (21/12/2026).
- [x] RPT-T005: Consolidado sin dictamen y con «No diligenció» (21/12/2026); regla oficial pendiente de producto.
- [x] RPT-T006: Spec, plan, tareas y decisión 36 (todas las exportaciones en segundo plano).
- [~] RPT-T007: El enlace lleva al frontend (21/12/2026); falta la ruta exacta con Leonardo.
- [ ] RPT-T009: Coordinar con el autor de `origin/fix/things`, que ya implementa esta historia, y con Daniel.
- [ ] RPT-T008: Alcance de CA-2 sobre las exportaciones de HU-08 y HU-14.

## Construcción

- [ ] RPT-T010: Motor `common/utils/institutional-workbook.ts` en streaming (encabezado, filtros, tipos, autofiltro, anchos, pie).
- [ ] RPT-T011: Enums `ReportType` y `ReportExportStatus`; migración de `public.report_exports`.
- [ ] RPT-T012: `ReportExportDao` y `PrismaReportExportDao`.
- [ ] RPT-T013: Esquemas Zod (cuerpo, consulta y respuesta) y mapper.
- [ ] RPT-T014: `ReportDefinition`, registro y `ReportDataDao` con lectura por cursor.
- [ ] RPT-T015: Consolidado de cumplimiento (§9.4).
- [ ] RPT-T016: `ReportExportRequestService` y `ReportExportQueryService`.
- [ ] RPT-T017: `ReportExportsController`; módulo registrado en `AppModule`.
- [ ] RPT-T018: Cola BullMQ, worker y `ReportExportRunner` (revalidación, estados, bitácora y reintentos).
- [ ] RPT-T019: `ReportFileStorage` local, caducidad y `ReportExportCleanup`.
- [ ] RPT-T020: Aviso por correo de exportación lista o fallida.
- [ ] RPT-T021: Reportes adicionales confirmados en RPT-T004.
- [ ] RPT-T022: Configuración: variables, volumen en `docker-compose.yml` y `.env.example`.

## Verificación y cierre

- [ ] RPT-T030: Pruebas unitarias.
- [ ] RPT-T031: Pruebas e2e.
- [ ] RPT-T032: Pruebas de integración (PostgreSQL, Redis y volumen).
- [ ] RPT-T033: OpenAPI regenerado y `openapi:lint`.
- [ ] RPT-T034: Changelog, `requirements.md` e `implementation-plan.md` actualizados.
- [ ] RPT-T035: Contrato final comunicado al frontend (Leonardo).

## Fuera del MVP

- [ ] RPT-T040: PDF de reportes ejecutivos.
- [ ] RPT-T041: Resto de reportes del §9.3 (riesgo, entrevistas, promociones y estados, bitácora).
- [ ] RPT-T042: Almacenamiento en la nube para los archivos.
