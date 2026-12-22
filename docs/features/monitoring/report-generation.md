# Generación en segundo plano de informes XLSX

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-163](../../use-cases/monitoring/UC-163-generate-report-file.md), [UC-164](../../use-cases/monitoring/UC-164-expire-report-files.md)
- Nombre: Generación en segundo plano de informes XLSX
- Dominio: monitoring (reports, common/utils)
- Estado: Implementado

## Objetivo

Tomar exportaciones pendientes, escribir el XLSX institucional, guardarlo, auditarlo, avisar y borrar archivos vencidos.

## Actores

Sistema (`ReportExportWorker`, `ReportExportRunner`).

## Precondiciones

Exportación `PENDING` con `available_at` cumplido, o `RUNNING` con arrendamiento vencido.

## Disparador

Temporizador de 5 s, sin solapamiento en la instancia ([`report-export-worker.service.ts:46`](../../../app/src/modules/reports/services/report-export-worker.service.ts#L46)).

## Ruta feliz

1. Expira archivos viejos y marca `FAILED` las exportaciones abandonadas sin intentos ([`report-export-worker.service.ts:71`](../../../app/src/modules/reports/services/report-export-worker.service.ts#L71)).
2. `claimNext` toma la más antigua con `SKIP LOCKED`, asigna `lease_id` y suma un intento.
3. En una transacción `REPEATABLE READ` (máx. 10 min) revalida al solicitante ([`report-export-runner.service.ts:41`](../../../app/src/modules/reports/services/report-export-runner.service.ts#L41)).
4. Lee nombres de filtros y las filas con cursor de servidor en lotes de 500 ([`prisma-report-data.dao.ts:74`](../../../app/src/modules/reports/dao/prisma-report-data.dao.ts#L74)).
5. Escribe el libro fila a fila; `markReady` condicionado al arrendamiento; audita `REPORT_EXPORT`.
6. Envía el correo con enlace a `FRONTEND_URL/reports/exports/{id}`.

## Flujos alternativos

- Una fila por beneficiario y periodo (por plan en `CONDONATION_PLANS`); `GRADES` exige ficha y `CONDONATION_PLANS` exige plan ([`report-query.ts:94`](../../../app/src/modules/reports/dao/report-query.ts#L94)).
- Más filas de las que admite una hoja: continúa en `Parte N` ([`institutional-workbook.ts:143`](../../../app/src/common/utils/institutional-workbook.ts#L143)).

Columnas comunes: Nombre, Documento, IES, Programa, Convocatoria, Sexo, Periodo ([`report-columns.ts:37`](../../../app/src/modules/reports/mapper/report-columns.ts#L37)).

| Informe             | Contenido adicional                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `COMPLIANCE`        | notas, estado, asistencia, autorreportes (número, estado, fechas, última tendencia), plan                   |
| `GRADES`            | modelo, semestre, cortes 1-6, notas, estado, asistencia                                                     |
| `RISK`              | cortes, nota estimada y final, avance evaluado, materias perdidas, méritos, niveles de riesgo por dimensión |
| `CONDONATION_PLANS` | versión, año, fechas, modalidad, estado, horas, evidencias, notas de revisión                               |

## Flujos de excepción

| Condición                | Efecto                                | Origen                                                                                                                  |
| ------------------------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Error transitorio        | `PENDING` con espera 60 s, 120 s      | [`report-export-worker.service.ts:114`](../../../app/src/modules/reports/services/report-export-worker.service.ts#L114) |
| 3.er fallo               | `FAILED`, log y correo de fallo       | [`report-export-worker.service.ts:121`](../../../app/src/modules/reports/services/report-export-worker.service.ts#L121) |
| `Report access changed.` | `FAILED` inmediato, sin correo        | [`report-export-runner.service.ts:45`](../../../app/src/modules/reports/services/report-export-runner.service.ts#L45)   |
| `Report lease expired.`  | Solo aviso; otro worker decide        | [`report-export-worker.service.ts:108`](../../../app/src/modules/reports/services/report-export-worker.service.ts#L108) |
| Celda no admitida        | `Invalid report cell.` (reintentable) | [`institutional-workbook.ts:273`](../../../app/src/common/utils/institutional-workbook.ts#L273)                         |
| Correo fallido           | Aviso; la exportación sigue `READY`   | [`report-export-worker.service.ts:154`](../../../app/src/modules/reports/services/report-export-worker.service.ts#L154) |
| Cola inaccesible         | `Report queue unavailable: ...`       | [`report-export-worker.service.ts:51`](../../../app/src/modules/reports/services/report-export-worker.service.ts#L51)   |

## Postcondiciones

`READY` con `row_count` y `finished_at`, y el archivo en el volumen `REPORT_STORAGE_DIR` (nombre: id de la exportación). Al terminar la descarga, `DELIVERED` y el archivo se borra; tras 24 h, `EXPIRED` y el archivo se borra.

## Contrato de API

No aplica: ver [solicitud y descarga](report-exports.md).

## Reglas de negocio

| ID         | Regla                                                                                                                                         | Código                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| BR-MON-055 | Antes de generar se revalida al solicitante: activo, mismo rol y, si es operador, misma IES. Si no, falla sin reintento ni correo.            | [`requester-access.ts:9`](../../../app/src/modules/reports/rules/requester-access.ts#L9)                              |
| BR-MON-056 | Hasta 3 intentos; espera de 60 s que se duplica.                                                                                              | [`retry-policy.ts:14`](../../../app/src/modules/reports/rules/retry-policy.ts#L14)                                    |
| BR-MON-057 | El arrendamiento dura 15 min; una ejecución caída se retoma o, agotados los intentos, pasa a `FAILED`.                                        | [`prisma-report-export.dao.ts:97`](../../../app/src/modules/reports/dao/prisma-report-export.dao.ts#L97)              |
| BR-MON-058 | Lectura, almacenamiento y auditoría `REPORT_EXPORT` ocurren en una transacción `REPEATABLE READ`; se audita el número de filas, no los datos. | [`report-export-runner.service.ts:41`](../../../app/src/modules/reports/services/report-export-runner.service.ts#L41) |
| BR-MON-059 | Los textos nunca se escriben como fórmula: celdas `inlineStr` y apóstrofo ante `= + - @ TAB CR`.                                              | [`xlsx-writer.ts:58`](../../../app/src/common/utils/xlsx-writer.ts#L58)                                               |
| BR-MON-060 | Los archivos `READY` con más de 24 h pasan a `EXPIRED` y se borra su contenido.                                                               | [`prisma-report-export.dao.ts:91`](../../../app/src/modules/reports/dao/prisma-report-export.dao.ts#L91)              |

## Componentes involucrados

[`report-export-worker.service.ts`](../../../app/src/modules/reports/services/report-export-worker.service.ts), [`report-export-runner.service.ts`](../../../app/src/modules/reports/services/report-export-runner.service.ts), [`requester-access.ts`](../../../app/src/modules/reports/rules/requester-access.ts), [`retry-policy.ts`](../../../app/src/modules/reports/rules/retry-policy.ts), [`report-query.ts`](../../../app/src/modules/reports/dao/report-query.ts), [`report-columns.ts`](../../../app/src/modules/reports/mapper/report-columns.ts), [`report-workbook.ts`](../../../app/src/modules/reports/mapper/report-workbook.ts), [`institutional-workbook.ts`](../../../app/src/common/utils/institutional-workbook.ts), [`report-exports.ts`](../../../app/src/config/report-exports.ts).

## Seguridad

Revalidación de acceso al generar. Inyección de fórmulas: todo texto se escribe como `inlineStr` y, si empieza por `=`, `+`, `-`, `@`, tabulador o CR, se antepone un apóstrofo ([`xlsx-writer.ts:58`](../../../app/src/common/utils/xlsx-writer.ts#L58)); se eliminan caracteres no válidos en XML. El apóstrofo queda visible (F-MON-021). El nombre del solicitante en el pie no pasa por ese filtro, solo por escape XML ([`institutional-workbook.ts:221`](../../../app/src/common/utils/institutional-workbook.ts#L221), F-MON-016). SQL parametrizado. Sin tope de filas (F-MON-014).

## Persistencia

`public.report_exports` (lease, intentos), vistas `public.v_*`, catálogos públicos, `public.audit_logs`. `markReady`, `markFailed` y `retryLater` exigen `lease_id`. Arrendamiento de 15 min, superior al límite de transacción de 10 min.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["Sistema"])
  UC163["UC-163 Generar el archivo del informe"]
  A0 --> UC163
  UC164["UC-164 Expirar archivos de informes"]
  A0 --> UC164
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  participant W as Worker
  participant E as ExportDao
  participant R as Runner
  participant D as DataDao
  participant M as MailService
  W->>E: expireOldFiles, failAbandoned, claimNext
  W->>R: run(lease)
  R->>D: runInSnapshot
  R->>E: findRequester
  R->>D: filterNames y readRows
  R->>E: markReady
  R->>R: audit REPORT_EXPORT
  W->>M: sendReportReadyEmail
```

### Actividad

```mermaid
flowchart TD
  A["Tick 5 s"] --> B["Expirar y fallar abandonadas"]
  B --> C{"Hay pendiente?"}
  C -- "No" --> Z["Fin"]
  C -- "Si" --> D{"Solicitante con acceso?"}
  D -- "No" --> F["FAILED sin correo"]
  D -- "Si" --> E["Escribir XLSX"]
  E --> G{"Error?"}
  G -- "No" --> H["READY, auditar, correo"]
  G -- "Si" --> I{"Intentos menores que 3?"}
  I -- "Si" --> J["PENDING con espera"]
  I -- "No" --> K["FAILED y correo"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> RUNNING: claimNext
  RUNNING --> READY: markReady
  RUNNING --> PENDING: reintento
  RUNNING --> FAILED: sin intentos o acceso perdido
  RUNNING --> RUNNING: lease vencido y retomado
  READY --> EXPIRED: 24 horas
```

## Pruebas

Existentes: [`report-export-worker.service.spec.ts`](../../../app/src/modules/reports/services/report-export-worker.service.spec.ts), [`report-export-runner.service.spec.ts`](../../../app/src/modules/reports/services/report-export-runner.service.spec.ts), [`retry-policy.spec.ts`](../../../app/src/modules/reports/rules/retry-policy.spec.ts), [`requester-access.spec.ts`](../../../app/src/modules/reports/rules/requester-access.spec.ts), [`report-workbook.spec.ts`](../../../app/src/modules/reports/mapper/report-workbook.spec.ts), [`reports.integration-spec.ts`](../../../app/test/reports.integration-spec.ts), `app/src/common/utils/xlsx-writer.spec.ts` e `institutional-workbook.spec.ts`.

No cubierto: expiración real tras 24 h, `failAbandoned` contra SQL, timeout de transacción, volumen grande, fórmula en un informe de extremo a extremo.

## Trazabilidad

| Comportamiento | Archivo                                                                                                  | Clase o función  | Evidencia         |
| -------------- | -------------------------------------------------------------------------------------------------------- | ---------------- | ----------------- |
| Arrendamiento  | [`prisma-report-export.dao.ts:97`](../../../app/src/modules/reports/dao/prisma-report-export.dao.ts#L97) | `claimNext`      | integración       |
| Reintento      | [`retry-policy.ts:14`](../../../app/src/modules/reports/rules/retry-policy.ts#L14)                       | `nextAttempt`    | spec              |
| Expiración     | [`prisma-report-export.dao.ts:91`](../../../app/src/modules/reports/dao/prisma-report-export.dao.ts#L91) | `expireOldFiles` | sin prueba de TTL |
| Fórmulas       | [`xlsx-writer.ts:58`](../../../app/src/common/utils/xlsx-writer.ts#L58)                                  | `toSafeCellText` | spec              |
