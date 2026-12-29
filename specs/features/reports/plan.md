# Plan de reportes y exportaciones (BDV-020)

> **Estado a 22/12/2026.** Lo construido difiere del plan en dos puntos: el libro Excel es el motor propio y no `exceljs`; y el libro se arma en memoria con tope de `REPORT_MAX_ROWS` filas antes de escribirlo al volumen `report_data` (`REPORT_STORAGE_DIR`; ya no se guarda en la base de datos). Desde el 24/12/2026 la cola es BullMQ, en un proceso aparte. El Excel en streaming queda como deuda técnica (`docs/audits/technical-debt/technical-debt.md`, F-RPT-02). Lo demás del plan sigue vigente; el avance está en `tasks.md`.

## Componentes

- Controlador: `ReportExportsController`, solo HTTP (permiso, Swagger, `Location`, cabeceras de descarga y `StreamableFile`).
- Servicios:
  - `ReportExportRequestService`: valida alcance, reporte restringido y exportaciones activas; guarda `PENDING` y encola.
  - `ReportExportQueryService`: lista, detalle y apertura del archivo de las exportaciones del usuario.
  - `ReportExportRunner`: lo ejecuta el worker; revalida al usuario, genera el archivo, cambia el estado, registra en la bitácora y avisa.
  - `ReportExportCleanup`: borra los archivos vencidos y marca `EXPIRED`.
- Worker: `ReportExportProcessor` (BullMQ), que solo llama al `ReportExportRunner`.
- Definiciones de reporte (patrón Strategy): cada reporte declara su `ReportType`, título, columnas (tipo y ancho), si es solo del administrador y cómo se leen sus filas.
- DAO:
  - `ReportExportDao` (abstracto) y `PrismaReportExportDao`: tabla `public.report_exports`.
  - `ReportDataDao` (abstracto) y `PrismaReportDataDao`: lectura por cursor de las vistas `public.v_*` y nombres para el encabezado.
- Puertos:
  - `ReportJobQueue` (abstracto) con `BullMqReportJobQueue`; en las pruebas unitarias y e2e, una cola que ejecuta en el mismo proceso.
  - `ReportFileStorage` (abstracto) con `LocalReportFileStorage` (disco en `REPORT_STORAGE_DIR`).
  - `ReportExportNotifier` (abstracto) con una implementación sobre `MailService`.
  - Existentes: `AuditLogger`, `TransactionRunner`, `ScopeService`.
- Mappers: `ReportExportMapper` (entidad → DTO) y `ReportFiltersMapper` (filtros → texto del encabezado).
- Reglas puras: `rules/report-export-status.ts` (transiciones permitidas) y, si se aprueba, `rules/compliance.rules.ts`.
- Común: `common/utils/institutional-workbook.ts` (motor en streaming con `exceljs`), enums `ReportType` y `ReportExportStatus` en `common/enums`.

## Arquitectura

```text
src/common/
├── enums/index.ts                       + ReportType, ReportExportStatus
└── utils/institutional-workbook.ts      encabezado, tabla tipada, autofiltro, pie; streaming

src/config/
└── report-exports.ts                    constantes y variables (directorio, caducidad, concurrencia…)

src/modules/reports/
├── reports.module.ts                    registrado en AppModule; cola y worker
├── report-exports.controller.ts         POST, GET lista, GET :id, GET :id/file
├── reports.types.ts                     ReportExport, ReportFilters, ReportColumn, ReportDefinition
├── definitions/
│   ├── report-definition.ts
│   ├── report-registry.ts               ReportType → definición
│   └── compliance.report.ts             §9.4
├── dao/
│   ├── report-export.dao.ts             + prisma-report-export.dao.ts
│   └── report-data.dao.ts               + prisma-report-data.dao.ts
├── jobs/
│   ├── report-job-queue.ts              puerto + BullMqReportJobQueue
│   └── report-export.processor.ts       worker
├── storage/
│   └── report-file-storage.ts           puerto + LocalReportFileStorage
├── notifications/
│   └── report-export-notifier.ts        puerto + aviso por correo
├── mapper/
├── rules/
├── schemas/
└── services/                            request, query, runner, cleanup
```

Si `check:structure` no admite las carpetas `jobs/`, `storage/` o `notifications/` dentro de un módulo, los puertos van a `common/ports` y las implementaciones a `services/`.

## Flujo

```text
POST /report-exports
  → validación (400) → @RequirePermission(EXPORT) (403)
  → ReportExportRequestService
      1. definición; restringida al ADMIN → 403
      2. ScopeService: fija la IES del operador; IES/programa/periodo/estudiante ajeno → 404
      3. exportaciones PENDING/RUNNING del usuario ≥ máximo → 409
      4. guarda report_exports (PENDING) y encola { exportId }
  → 201 + Location

Worker (ReportExportProcessor → ReportExportRunner)
  1. PENDING → RUNNING (si ya no está PENDING, termina sin hacer nada: idempotente)
  2. relee al usuario: inactivo, sin EXPORT o con otra IES → FAILED
  3. escribe el XLSX en streaming a un archivo temporal
     (ReportDataDao entrega bloques de REPORT_READ_BATCH_SIZE)
  4. mueve el archivo a su ruta final
  5. en una transacción: COMPLETED + row_count + expires_at, y REPORT_EXPORT en la bitácora
  6. aviso por correo con el enlace (un fallo del correo solo se registra)
  Error: reintento con espera exponencial; al agotarse, FAILED, borra el temporal y avisa

GET /report-exports/:id/file
  → solo del usuario (404) → COMPLETED (409) → stream del archivo
```

## Lectura y memoria

- Lectura por cursor sobre la clave de la fila (`ORDER BY ies_id, id` y `WHERE (ies_id, id) > ($lastIes, $lastId)`), nunca `OFFSET`.
- Cada bloque trae sus datos relacionados en la misma consulta (agregaciones de autorreportes, plan más reciente y conteo de evidencias).
- `ExcelJS.stream.xlsx.WorkbookWriter` escribe a disco y confirma cada fila (`commit`): la memoria no crece con el número de filas.
- Las vistas `v_*` desaparecen mientras se migra una IES (`specs/database.md`): el trabajo falla y se reintenta; nunca se entrega un reporte incompleto.

## Configuración

| Constante o variable                         | Valor propuesto                                                |
| -------------------------------------------- | -------------------------------------------------------------- |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | Ya en `deploy/compose/docker-compose.dev.yml` y `.env.example` |
| `REPORT_STORAGE_DIR`                         | Variable; volumen `report_data` de Docker                      |
| `REPORT_EXPORT_TTL_HOURS`                    | 72                                                             |
| `REPORT_EXPORT_MAX_ACTIVE_PER_USER`          | 3                                                              |
| `REPORT_WORKER_CONCURRENCY`                  | 2                                                              |
| `REPORT_JOB_ATTEMPTS`                        | 3, con espera exponencial                                      |
| `REPORT_READ_BATCH_SIZE`                     | 1 000                                                          |
| `EXCEL_MAX_ROWS`                             | 1 048 576 (límite de una hoja)                                 |

Además: el volumen `report_data` en `deploy/compose/docker-compose.dev.yml` y la variable `REPORT_STORAGE_DIR` en `.env.example` (hecho). El archivo se borra al entregarse (`DELIVERED`) o a las 24 h (`EXPIRED`).

## Pruebas

- Unitarias:
  - `institutional-workbook`: se vuelve a leer el archivo y se comprueban el encabezado, los filtros, los tipos y formatos, el autofiltro, los paneles fijos, el pie y la neutralización de fórmulas.
  - `ReportExportRequestService` con DAO en memoria: alcance del operador, `404` fuera del alcance, `403` del reporte restringido, `409` por exportaciones activas, encolado.
  - `ReportExportRunner`: transiciones, idempotencia, revalidación del usuario, `FAILED` con borrado del temporal, bitácora sin filas, aviso.
  - `ReportExportQueryService`: solo las del usuario, `409` si no está lista o caducó.
  - `ReportExportCleanup`: borra los vencidos y marca `EXPIRED`.
  - Definición de cumplimiento, esquema del cuerpo y reglas de estado.
- E2E (`test/report-exports.e2e-spec.ts`, con la cola en el mismo proceso): `401`, `403` del estudiante, alcance del operador, `400`, `201` + `Location`, estado, descarga legible, `404` de la exportación ajena y bitácora.
- Integración (Testcontainers con PostgreSQL y Redis): flujo completo con BullMQ, consolidado con varias IES, reintento tras un fallo y una exportación de volumen (por ejemplo, 50 000 filas) sin crecimiento de memoria apreciable.

## Orden de construcción

1. Spec, plan, tareas y decisión 36. ✅
2. Motor `institutional-workbook` y sus pruebas.
3. Enums, migración de `report_exports` y `ReportExportDao`.
4. Esquemas, definiciones, registro y `ReportDataDao` con el consolidado.
5. Servicios de petición y consulta, y controlador (con la cola en el mismo proceso).
6. Cola BullMQ, worker, almacenamiento local, runner y limpieza.
7. Aviso por correo.
8. Reportes adicionales confirmados (P-5).
9. E2E e integración.
10. OpenAPI, `deploy/compose/docker-compose.dev.yml`, `.env.example`, changelog, `requirements/README.md` e `implementation-plan.md`.
