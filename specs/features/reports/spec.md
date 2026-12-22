# Especificación de reportes y exportaciones (BDV-020, PBI 2057)

Estado a 22/12/2026: implementado con una cola propia en PostgreSQL; el uso de **BullMQ y Redis** para la cola queda como **deuda técnica** (ver F-RPT-01 en `docs/audit/technical-debt.md`). Responsables: backend, Daniel; frontend, Leonardo. El administrador, el supervisor y el operador de la IES (los roles con `export`) piden un reporte con filtros; el sistema lo genera **siempre en segundo plano** con formato institucional, avisa por correo con un enlace y el usuario lo descarga desde la plataforma. Cada exportación queda en la bitácora (decisión 36). Los componentes están en `plan.md`; los pendientes, en `tasks.md`.

## Historia de usuario

Como Administrador u Operador IES, quiero generar y exportar reportes de gestión, seguimiento académico, riesgo, entrevistas, autorreportes, condonación y cumplimiento con filtros y en formato institucional, para rendir cuentas con información completa.

Tareas de backend de la PBI:

1. Generación de reportes con filtros, sin límite de registros, y proceso en segundo plano para volúmenes grandes.
2. Reporte consolidado de cumplimiento del beneficiario.
3. Formato institucional (logo, título, filtros, encabezados, fecha y pie) y registro de quién exportó y cuándo.

La tarea 4 (selector de reporte y filtros, descarga en Excel y PDF en reportes ejecutivos) es del frontend.

## Criterios de aceptación (PBI 2057)

| #    | Criterio                                                                                                                                         | Cómo se cumple                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| CA-1 | Dado que exporto un reporte con filtros, cuando se genera, entonces incluye el 100 % de los registros filtrados, sin límite de 20.               | Lectura por bloques y escritura en streaming a disco, sin tope propio; el único límite es el de filas de Excel. |
| CA-2 | Dado cualquier reporte exportado, cuando lo abro, entonces tiene logo, título, filtros aplicados, encabezados con formato y fecha de generación. | Motor común de formato institucional para todos los reportes de este módulo. Alcance sobre HU-08 y HU-14: P-7.  |
| CA-3 | Dado un reporte muy grande, cuando lo solicito, entonces se procesa en segundo plano y recibo un enlace de descarga.                             | Toda exportación va a una cola (BullMQ sobre Redis); al terminar se envía un correo con el enlace.              |
| CA-4 | Dado que soy Operador IES, cuando exporto, entonces solo obtengo datos de mi institución.                                                        | El alcance se fija al pedir y se vuelve a comprobar en el worker; la descarga solo es de quien lo pidió.        |
| CA-5 | Dado que se exporta un reporte, cuando termina, entonces queda registrado quién lo exportó y cuándo.                                             | `REPORT_EXPORT` en la bitácora al terminar, con filtros y filas; la tabla `report_exports` guarda las fechas.   |

## Requisitos confirmados (diseño funcional, F12, §9.3, §9.4, §9.5 y §11)

- F12.1: el usuario elige el reporte y los filtros (periodo, año de convocatoria, sexo, universidad, programa y estudiante). Un operador solo ve su IES.
- F12.2: el reporte trae **todos** los registros que cumplen los filtros; se elimina el límite de 20. Los grandes se procesan en segundo plano y se envía un enlace.
- F12.3 y §9.5: formato institucional:
  - Encabezado con logo, nombre del programa, nombre del reporte, filtros aplicados y fecha y hora de generación.
  - Encabezados de columna con estilo, tipos de datos correctos (fechas, porcentajes, notas con decimales), filtros de tabla y ancho ajustado.
  - Pie con responsable y página.
  - Generación asíncrona con notificación.
- F12.4: descarga en Excel (PDF solo en reportes ejecutivos, fuera del MVP de backend) y registro de quién exportó y cuándo.
- §9.4: consolidado de cumplimiento por beneficiario.
- §11: exportan el Administrador (todo), el Operador IES (su IES) y el perfil de Consulta; el Estudiante no exporta. En el código, `export` lo tienen `ADMIN`, `SUPERVISOR` e `IES_OPERATOR` (el perfil de Consulta no existe, decisión 6).

## Alcance del MVP

| Requisito                                         | Estado en el MVP                                                     |
| ------------------------------------------------- | -------------------------------------------------------------------- |
| F12.1 Filtros y alcance                           | Incluido.                                                            |
| F12.2 Sin límite de registros                     | Incluido.                                                            |
| F12.2 y §9.5 Segundo plano con aviso y enlace     | Incluido: **todas** las exportaciones van a la cola (decisión 36).   |
| F12.3 y §9.5 Formato institucional                | Incluido.                                                            |
| F12.4 Excel                                       | Incluido.                                                            |
| F12.4 PDF de reportes ejecutivos                  | Fuera del MVP.                                                       |
| F12.4 Registro de quién exportó y cuándo          | Incluido.                                                            |
| §9.4 Consolidado de cumplimiento                  | Incluido (primer reporte).                                           |
| §9.3 Otros reportes                               | Por confirmar (P-5). Propuesta: notas por IES y plan de condonación. |
| Exports de HU-08 y HU-14 en formato institucional | Por confirmar (P-7).                                                 |

## Contrato de la API (propuesto, pendiente de aprobación)

| Método | Ruta                              | Permiso  | Alcance         | Éxito                | Errores propios |
| ------ | --------------------------------- | -------- | --------------- | -------------------- | --------------- |
| POST   | `/api/v1/report-exports`          | `export` | Global o su IES | `201` + `Location`   | 400, 404, 409   |
| GET    | `/api/v1/report-exports`          | `export` | Las del usuario | `200` `{data, meta}` | 400             |
| GET    | `/api/v1/report-exports/:id`      | `export` | Las del usuario | `200`                | 404             |
| GET    | `/api/v1/report-exports/:id/file` | `export` | Las del usuario | `200` XLSX           | 404, 409, 410   |

Todas responden también `401` sin sesión y `403` sin permiso (los documentan `openapi-errors.ts` y `@RequirePermission`).

### Pedir una exportación

`POST /report-exports` con cuerpo estricto (`z.strictObject`; cualquier otro campo responde `400`):

| Campo           | Tipo                                      | Obligatorio | Nota                                                   |
| --------------- | ----------------------------------------- | ----------- | ------------------------------------------------------ |
| `reportType`    | enum `ReportType`                         | Sí          | En el MVP, `COMPLIANCE` y los que se confirmen en P-5. |
| `periodId`      | texto                                     | No          | Periodo académico.                                     |
| `cohortYear`    | entero                                    | No          | Año de convocatoria.                                   |
| `sex`           | `FEMALE`, `MALE`, `OTHER`, `NOT_REPORTED` | No          | Mismos valores que el dashboard.                       |
| `iesId`         | texto                                     | No          | Para el operador, solo su IES (`404` si es otra).      |
| `programId`     | texto                                     | No          |                                                        |
| `beneficiaryId` | texto                                     | No          | Un estudiante fuera del alcance responde `404`.        |

- Responde `201` con la exportación en estado `PENDING` y la cabecera `Location` (`LocationHeaderInterceptor`). No espera a que el archivo esté listo.
- `400`: cuerpo inválido. `403`: reporte restringido al administrador. `404`: IES, programa, periodo o estudiante inexistente o fuera del alcance. `409`: el usuario ya tiene `REPORT_EXPORT_MAX_ACTIVE_PER_USER` exportaciones en `PENDING` o `RUNNING`.

### Consultar exportaciones

- `GET /report-exports?page&limit&status`: las exportaciones del usuario de la sesión, de la más reciente a la más antigua.
- `GET /report-exports/:id`: una exportación del usuario; `404` si no existe o es de otra persona.
- Forma de la respuesta:

```json
{
  "id": "uuid",
  "reportType": "COMPLIANCE",
  "status": "PENDING | RUNNING | COMPLETED | FAILED | EXPIRED",
  "filters": { "periodId": "…", "iesId": "…" },
  "rowCount": 1234,
  "fileName": "compliance-2026-12-18.xlsx",
  "error": null,
  "requestedAt": "2026-12-18T15:04:05.000Z",
  "startedAt": "…",
  "completedAt": "…",
  "expiresAt": "…"
}
```

`rowCount`, `fileName`, `startedAt`, `completedAt` y `expiresAt` son `null` hasta que aplican. `error` solo trae un mensaje genérico en inglés, nunca el detalle interno.

### Descargar

- `GET /report-exports/:id/file`: el XLSX (`Content-Type` de XLSX y `Content-Disposition: attachment`), con nombre `<reporte>-<aaaa-mm-dd>.xlsx` en fecha de Colombia.
- `404`: no existe o es de otra persona. `409`: todavía no está lista, falló o ya caducó (`EXPIRED`). `410`: ya se descargó (`DELIVERED`); el archivo se borra al entregarlo, así que se descarga una sola vez.

### Ciclo de vida

```text
PENDING ──worker lo toma──▶ RUNNING ──▶ READY ──descarga──▶ DELIVERED
                                              └──caduca──▶ EXPIRED
                               │
                               └──▶ FAILED (tras agotar los reintentos)
```

## Segundo plano

- **Deuda técnica (no implementado):** cola `report-exports` en **BullMQ** sobre el Redis que ya define `docker-compose.yml` (`REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`). El trabajo solo lleva el id de la exportación; los filtros y el usuario se leen de la base.
- **Vigente hoy:** `ReportExportWorker`, un worker propio que sondea PostgreSQL cada 5 s y reclama las exportaciones con arrendamiento. **Deuda técnica:** concurrencia configurable con `REPORT_WORKER_CONCURRENCY`; se puede separar después sin cambiar el contrato.
- Reintentos: `REPORT_JOB_ATTEMPTS` con espera exponencial. Al agotarlos, `FAILED`, y el archivo parcial se borra.
- **Antes de generar**, el worker vuelve a leer al usuario de la base: si ya no está `ACTIVE`, perdió el permiso `export` o cambió su IES, la exportación pasa a `FAILED` sin generar nada.
- **Archivo (vigente):** el libro se escribe en una carpeta privada del servidor (`REPORT_STORAGE_DIR`, por defecto `report-files`; volumen `report_data` en Docker), detrás del puerto `ReportFileStorage` (`LocalReportFileStorage`). Se escribe a un archivo temporal y se renombra al terminar; el nombre es el id de la exportación (nunca datos personales) y no se sirve estáticamente. Los datos de los estudiantes no quedan en PostgreSQL ni en sus respaldos. Si la escritura falla no queda `READY`; si falla el cambio de estado, se borra el archivo. Con varias réplicas el volumen debe ser compartido; si no, el archivo solo está en la réplica que lo generó.
- **Entrega:** la descarga hace stream desde disco y, cuando la respuesta termina (evento `finish`), borra el archivo y marca la exportación `DELIVERED`. Si la conexión se corta antes, el archivo se conserva hasta la caducidad. Una segunda descarga responde `410`.
- **Caducidad:** el archivo vive 24 h (`REPORT_FILE_TTL_HOURS`). El worker borra del disco los vencidos, marca `EXPIRED` y, al arrancar y cada hora, barre los archivos huérfanos (sin exportación `READY`, con más de 20 minutos). Un error de borrado se registra sin datos personales y no detiene al worker.
- **Aviso:** al terminar, un correo a quien la pidió con un enlace a la plataforma (`FRONTEND_URL` + la ruta que defina el frontend), nunca el archivo adjunto ni un enlace público. Si falla, otro correo avisa que no se pudo generar. Un error al enviar el correo se registra con `Logger` y no cambia el estado de la exportación.
- **Exportaciones a medias:** hoy, si la API se reinicia, otro worker retoma la exportación cuando vence el arrendamiento de 15 min. Con BullMQ (deuda técnica) se recuperarían los trabajos detenidos y los vuelve a ejecutar.

## Formato institucional (§9.5)

Un mismo motor para todos los reportes:

1. **Encabezado** (filas superiores, antes de la tabla):
   - Logo (`src/images/logo_alcaldia.png`, el mismo de los correos, pendiente de confirmar en P-4).
   - «Beca de tu Vida» y el nombre del reporte.
   - Filtros aplicados en texto legible: nombres de IES, programa, periodo y estudiante, no sus ids; «All» si un filtro no se aplicó.
   - Fecha y hora de generación en `America/Bogota` y el nombre de quien exporta.
2. **Tabla:**
   - Fila de encabezados con estilo (negrita y relleno) y paneles fijos debajo de ella.
   - Autofiltro sobre la tabla.
   - Ancho de cada columna definido por el reporte.
   - Tipos de celda reales: `TEXT`, `INTEGER`, `DECIMAL` (dos decimales), `PERCENT` y `DATE` (`dd/mm/aaaa`). El documento de identidad siempre es `TEXT` para no perder ceros a la izquierda.
   - Un valor vacío deja la celda vacía, no escribe `0` ni «null».
3. **Pie de impresión:** responsable (quien exporta) y «Página N de M».
4. **Seguridad:** toda celda de texto pasa por `toSafeCellText` (inyección de fórmulas, OWASP) y se quitan los caracteres que XML no admite.

Los textos del archivo (títulos, columnas y nombres de filtros) están en inglés, como el resto de textos al usuario (AGENTS.md §2).

## Consolidado de cumplimiento (§9.4)

Una fila por beneficiario y periodo con ficha de seguimiento (`v_tracking_records`). Con `periodId`, solo ese periodo; sin él, todos los periodos del alcance.

| Sección               | Columna                      | Tipo      | Origen                                                          |
| --------------------- | ---------------------------- | --------- | --------------------------------------------------------------- |
| Información general   | Nombre                       | `TEXT`    | `v_beneficiaries.full_name`                                     |
|                       | Documento                    | `TEXT`    | `v_beneficiaries.document_number`                               |
|                       | Universidad                  | `TEXT`    | `public.ies.name`                                               |
|                       | Programa                     | `TEXT`    | `public.programs.name`                                          |
|                       | Semestre                     | `INTEGER` | `v_tracking_records.semester`                                   |
|                       | Periodo                      | `TEXT`    | `public.academic_periods.code`                                  |
| Seguimiento académico | Promedio (escala IES)        | `DECIMAL` | `v_tracking_records.final_grade`                                |
|                       | Promedio normalizado (0-100) | `DECIMAL` | `v_tracking_records.normalized_grade`                           |
|                       | Estado académico             | `TEXT`    | `v_tracking_records.academic_status`                            |
|                       | Fecha de registro            | `DATE`    | `v_tracking_records.closed_at`, o `updated_at` si sigue abierta |
| Permanencia           | Asistencia                   | `PERCENT` | `v_tracking_records.attendance_pct`                             |
|                       | Fecha de seguimiento         | `DATE`    | `v_tracking_records.updated_at`                                 |
| Autorreportes         | Autorreportes realizados     | `INTEGER` | `COUNT` de `v_self_reports` del periodo                         |
|                       | Fechas de los autorreportes  | `TEXT`    | `submitted_at` del periodo, separadas por coma                  |
|                       | Última tendencia             | `TEXT`    | `trend` del autorreporte más reciente del periodo               |
| Plan de condonación   | Modalidad                    | `TEXT`    | Plan más reciente del periodo (`v_condonation_plans`)           |
|                       | Estado del plan              | `TEXT`    | `status`                                                        |
|                       | Fecha de aprobación          | `DATE`    | `approved_at`                                                   |
|                       | Evidencias cargadas          | `INTEGER` | `COUNT` de `v_evidences` del plan                               |
|                       | Observaciones                | `TEXT`    | `review_notes`                                                  |

Pendientes de definición (provisionales hasta que se confirmen):

- **Dictamen «cumple / no cumple»:** §9.4 no define la regla. Mientras no exista, el reporte muestra los datos sin dictamen (P-6).
- **«Estado» de cada autorreporte** (§9.4): el modelo no guarda un estado aparte de la tendencia; se exporta la tendencia y el número realizado. Un estudiante sin autorreporte muestra `0` (§13 pide marcar «No diligenció», P-6).
- **Varios planes en un periodo:** se toma el más reciente por `created_at`.

## Reporte de riesgo (§9.3)

Los cortes del estudiante van en una fila, `Corte 1` a `Corte 6` (un modelo admite de 1 a 6), con la nota enviada de cada uno.

## Reglas de negocio y seguridad

- Orden de las guardas al pedir: cuerpo válido (`400`) → permiso (`403`) → reporte restringido al administrador (`403`) → alcance de IES, programa, periodo y estudiante (`404`) → exportaciones activas del usuario (`409`) → guardar `PENDING` → encolar.
- **Alcance:** el operador queda forzado a su IES aunque no envíe `iesId`, y la IES efectiva se guarda en la exportación. Un `iesId` distinto responde `404`. El administrador y el supervisor tienen alcance global.
- **Cada usuario solo ve y descarga sus exportaciones** (`404` para las demás), también el administrador.
- **Sin tope de filas propio** (CA-1). Si un reporte supera el máximo de filas de una hoja de Excel (1 048 576), la exportación falla con un mensaje que pide acotar los filtros.
- **Bitácora:** al terminar, `REPORT_EXPORT` con el usuario, la IES efectiva, el tipo de reporte, los filtros y el número de filas; **nunca las filas**. La tabla `report_exports` conserva quién la pidió y cuándo se pidió, empezó y terminó.
- **Datos sensibles:** no se exportan respuestas de autorreportes ni el texto de entrevistas (decisión 31). Los archivos caducan y se borran.
- **Fechas:** en `America/Bogota` (AGENTS.md §8).

## Modelo de datos

Migración aditiva en `public`:

- Enum `ReportExportStatus` (`PENDING`, `RUNNING`, `COMPLETED`, `FAILED`, `EXPIRED`) y enum `ReportType`.
- Tabla `report_exports`: `id`, `requested_by_id` (FK a `users`), `ies_id` (IES efectiva, nula si es global), `report_type`, `filters` (JSONB), `status`, `row_count`, `file_path`, `file_size_bytes`, `error_message`, `requested_at`, `started_at`, `completed_at`, `expires_at`.
- Índices: `(requested_by_id, requested_at DESC)` para la lista y `(status, expires_at)` para la limpieza.
- CHECK: `COMPLETED` exige `file_path` y `row_count`.

## Fuera de alcance

- PDF de reportes ejecutivos.
- Implementar los módulos de riesgo, entrevistas, condonación o evidencias: esta historia solo **lee** sus datos de las vistas `public.v_*` (AGENTS.md §1). Fuera de los seeds, esos reportes pueden salir vacíos.
- Almacenamiento en la nube (S3 o similar): el puerto `ReportFileStorage` lo permite sin cambiar el servicio.

## Preguntas abiertas

El idioma del archivo (títulos, columnas y filtros en español) es la decisión 37.

- P-1: criterios de aceptación de la PBI 2057 (recibidos el 18/12/2026; ver la sección de criterios).
- P-2: aprobación del contrato de `/report-exports` y de los valores propuestos (72 h de caducidad, exportaciones activas por usuario).
- P-3: aprobación de las dependencias `bullmq` y `exceljs`.
- P-4: si el logo de los correos (`logo_alcaldia.png`) sirve como logo institucional de los reportes.
- ~~P-5~~ (resuelta el 21/12/2026): entran Cumplimiento, Notas, Riesgo y Planes de condonación. El de Riesgo se completa con las columnas del §9.3. Entrevistas, Promociones y estados, y Bitácora quedan fuera del MVP.
- ~~P-6~~ (resuelta el 21/12/2026): el consolidado no lleva dictamen; solo exporta los datos del §9.4, y un estudiante sin autorreporte en el periodo muestra «No diligenció». La regla oficial se pedirá a producto.
- P-7: si CA-2 («cualquier reporte exportado») obliga a pasar al formato institucional las exportaciones de seguimiento (HU-08) y autorreportes (HU-14) dentro de esta historia.
- P-8 (decidida en parte el 21/12/2026): el enlace del correo lleva a una pantalla del frontend (`FRONTEND_URL` + ruta con el id de la exportación), que descarga con la sesión del usuario. Falta acordar la ruta exacta con Leonardo.
- P-9 (decidida el 22/12/2026): los archivos se guardan en un volumen privado de la API y se borran al entregarlos.
