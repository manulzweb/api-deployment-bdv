# Especificación de bienestar y proyecto de vida (HU-12 / BDV-012)

Fuente: diseño funcional v1.0, F7 (paso 1 y F7.3), secciones 8.1, 8.2, 10, 11, 12 y 16 (pregunta 9). Criterio de aceptación principal: CA-08.

Historia: como Operador IES, registro y consulto indicadores de bienestar (salud física, bienestar emocional y social) y de proyecto de vida (metas, motivación, plan de acción) de cada beneficiario, para el seguimiento integral y para alimentar el riesgo.

No es BDV-014 (autorreportes del estudiante): aquí registra el operador, no el estudiante.

## Modelo de datos

Se reutiliza `ies_<código>.wellbeing_indicators` (entidad `IndicadorBienestar` del §10, hija de la ficha de seguimiento). La migración tenant `20261218120000_wellbeing_scale` añade:

| Columna            | Uso                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------- |
| `scale`            | `LEVEL` (Bajo/Medio/Alto) o `NUMERIC` (entero de 1 a 5). Nula solo en filas anteriores |
| `registered_by_id` | Usuario que registró el valor (FK a `public."user"`, `ON DELETE SET NULL`)             |
| `updated_by_id`    | Usuario de la última corrección                                                        |

Cada fila identifica beneficiario y periodo a través de su ficha (`tracking_record_id`), la IES por el esquema, la dimensión, el indicador, el valor, la escala, la observación, las fechas (`created_at`, `updated_at`) y los responsables. El historial de correcciones está en `public.audit_logs`.

Restricciones de la base, solo para filas con `scale`:

- `wellbeing_indicators_scale_value_check`: `LEVEL` admite `LOW`, `MEDIUM` y `HIGH`; `NUMERIC`, de `1` a `5`.
- `wellbeing_indicators_catalog_check`: el indicador es del catálogo y de su dimensión.
- `wellbeing_indicators_notes_check`: observación nula o de 1 a 1000 caracteres.
- Se mantiene `@@unique([trackingRecordId, indicator])`: un valor por indicador y ficha (periodo).
- Se mantiene el trigger `trg_wellbeing_indicators_valid`: no se escribe en una ficha `CLOSED` ni en un periodo cerrado (global o de la IES).

Las filas escritas antes de HU-12 (por ejemplo, `motivation` del seed antiguo) se conservan sin cambios. Se leen con `scale: null` y no se pueden corregir (`409`). No se reclasifican ni se borran.

## Catálogo de indicadores

Son los cuatro indicadores del diseño (F7 y §8.1), los mismos que muestra el formulario del frontend:

| Clave              | Dimensión      | Nombre en el diseño              |
| ------------------ | -------------- | -------------------------------- |
| `PHYSICAL_HEALTH`  | `WELLBEING`    | Salud física y autocuidado       |
| `EMOTIONAL_SOCIAL` | `WELLBEING`    | Bienestar emocional y social     |
| `GOALS_MOTIVATION` | `LIFE_PROJECT` | Definición de metas y motivación |
| `ACTION_PLAN`      | `LIFE_PROJECT` | Plan de acción para el futuro    |

El texto de la HU nombra seis aspectos (salud física, bienestar emocional, bienestar social, metas, motivación y plan de acción). El diseño los agrupa en estos cuatro. Separarlos en seis es una decisión de producto pendiente (`decisions.md`, D-1).

## Escalas

- `LEVEL`: `LOW`, `MEDIUM`, `HIGH` (Bajo, Medio, Alto).
- `NUMERIC`: enteros de 1 a 5. Se rechazan decimales, `0`, `6` y números enviados como texto.
- Cada valor guarda su escala: un cambio posterior de la escala en uso no cambia la lectura del historial.
- Un valor no es un nivel de riesgo. No hay conversión entre escalas.
- «Sin información» es la ausencia del indicador: no se envía ni se guarda como cero ni como bajo.

## Reglas

- **Ficha previa:** los indicadores se registran sobre una ficha de seguimiento existente (HU-08). No se crean fichas automáticamente. Una ficha requiere un modelo de calificación publicado y asignado: sin él, `POST /tracking-records` responde `409` y no hay dónde registrar bienestar (`decisions.md`, D-6).
- **Escritura:** la ficha debe estar `OPEN` o `CORRECTION_PENDING` (misma regla que HU-08) y el periodo no puede estar cerrado, ni globalmente ni para la IES. El plazo de notas (`canWriteGrades`) **no** se aplica a bienestar.
- **Bloqueo y cierre del periodo:** cada escritura abre una transacción en el esquema de la IES y bloquea, en este orden:
  1. el periodo (`public.academic_periods`, `FOR SHARE`);
  2. su configuración para la IES (`public.period_ies_configs`, `FOR SHARE`, si existe);
  3. la ficha (`FOR UPDATE`).

  Después comprueba que ni el periodo ni la configuración están cerrados y que la ficha es editable. Los cierres (`PeriodLifecycleService.close` y `PeriodIesService.approveClosure`) actualizan una de esas filas: un cierre que empieza durante la escritura espera a que esta termine, y una escritura que empieza durante un cierre lo ve confirmado y responde `409`. Ningún cierre bloquea fichas, así que el orden no produce interbloqueos. El trigger revalida además el cierre dentro de la transacción.

- **Sin configuración previa:** si la IES aún no tiene fila de configuración, no hay fila que bloquear. Por eso `approveClosure` bloquea primero la fila del periodo (`FOR NO KEY UPDATE`): una solicitud y una aprobación hechas durante una escritura esperan a que esta termine (`decisions.md`, D-9).
- GET /tracking-records/:trackingRecordId/wellbeing-frequency devuelve { months, cycle }. PATCH en la misma ruta requiere permiso IES_CONFIGURE y { months, reason }, con meses enteros de 1 a 12. La primera medición bloquea la configuración. Con frecuencia configurada, fuera del periodo cycle es null y registrar responde 409.
- **Un valor por indicador, ficha y ciclo** un segundo `POST` del mismo indicador responde `409`. Los cambios se hacen con `PATCH`.
- **Corrección:** `scale` y `value` viajan juntos; `notes: null` borra la observación; `reason` es opcional y es un código (`DATA_ENTRY_ERROR`, `WRONG_SCALE`, `UPDATED_ASSESSMENT`, `OTHER`), no texto libre. Si nada cambia, responde `200` sin escribir ni auditar.
- **Validación estricta (`400`):** campos desconocidos o protegidos, indicador fuera del catálogo o de otra dimensión, valor fuera de su escala, decimales, nulos, vacíos, observaciones vacías, de más de 1000 caracteres o con caracteres de control (se permiten tabulador y saltos de línea).

## Endpoints

| Método | Ruta                                                                    | Permiso            | Respuesta              |
| ------ | ----------------------------------------------------------------------- | ------------------ | ---------------------- |
| GET    | `/tracking-records/:trackingRecordId/wellbeing-indicators`              | `wellbeing:view`   | `200` `{ data, meta }` |
| POST   | `/tracking-records/:trackingRecordId/wellbeing-indicators`              | `wellbeing:record` | `201` + `Location`     |
| GET    | `/tracking-records/:trackingRecordId/wellbeing-indicators/:indicatorId` | `wellbeing:view`   | `200`                  |
| PATCH  | `/tracking-records/:trackingRecordId/wellbeing-indicators/:indicatorId` | `wellbeing:record` | `200`                  |
| GET    | `/beneficiaries/:beneficiaryId/wellbeing-indicators`                    | `wellbeing:view`   | `200` `{ data, meta }` |

Errores: `400` (validación), `401` (sin sesión o sesión cerrada), `403` (rol sin permiso), `404` (ficha, indicador o beneficiario inexistente o fuera del alcance), `409` (ficha no editable, periodo cerrado, indicador ya registrado o fila sin escala). No hay borrado físico.

## Historial

`GET /beneficiaries/:beneficiaryId/wellbeing-indicators` devuelve los indicadores de todos los periodos del beneficiario:

- Filtros: `periodId`, `dimension`, `indicator`, `from` y `to` (fecha de registro, en `America/Bogota`; `from` es el inicio del día y `to` el final).
- Orden: `created_at` descendente y `id`, estable entre páginas.
- Paginación estándar (`limit` máximo 100). La página y `meta.total` se leen en una transacción `REPEATABLE READ` de solo lectura: ven el mismo snapshot.
- Una sola consulta con join a la ficha, sin N+1, solo en el esquema de la IES del beneficiario (resuelta con `public.beneficiary_index`).

Las gráficas son del frontend.

## Seguridad

- Permisos nuevos y específicos: `wellbeing:view` (`IES_OPERATOR`, `ADMIN`) y `wellbeing:record` (`IES_OPERATOR`). `reports:view` no da acceso: también lo tiene el `STUDENT`.
- El `SUPERVISOR` y el `STUDENT` no ven bienestar (`403`). Ver la decisión D-4.
- Alcance con `ScopeService.assertStudentAccess`: fuera de la IES del operador, `404`.
- Las observaciones solo las ven quienes tienen `wellbeing:view`. No van a la bitácora, al evento ni a los logs del módulo, y los errores de validación no repiten el texto rechazado (probado en e2e).
- El motivo de una corrección es un código: la bitácora es de solo inserción y un texto libre podría guardar datos de salud que después no se pueden borrar. La bitácora la consulta solo el `ADMIN` (`audit-log:view`), que ya tiene `wellbeing:view`.
- Fuera del módulo: un error inesperado (`500`) lo registra Nest con su mensaje y su traza. Los valores ya pasaron la validación y los errores de la base convertidos en `409` solo devuelven el mensaje de la regla. No se garantiza que un error interno de un tercero (Prisma o el driver) nunca incluya un valor.
- El sistema no hace diagnósticos: guarda lo que registra el operador.

## Bitácora

- `CREATE` al registrar y `UPDATE` al corregir, entidad `WellbeingIndicator`, con `iesId` y `studentId` (beneficiario), en la misma transacción. Si la bitácora falla, el valor no se guarda.
- `oldValue` y `newValue` llevan ficha, periodo, dimensión, indicador, escala, valor y `hasNotes`; `newValue` añade `notesChanged`. Nunca el texto de la observación.
- `reason` guarda el código del motivo o queda nulo.
- El valor anterior es el real: se lee después de bloquear la ficha, y todos los escritores la bloquean antes.

## Riesgo

- Tras el commit se publica `wellbeing.indicator.changed` con `indicatorId`, `iesId`, `beneficiaryId`, `periodId`, `trackingRecordId`, `dimension`, `indicator`, `scale`, `value`, `change` (`REGISTERED` o `CORRECTED`), `userId` y `updatedAt` (momento en que se guardó). Sin observaciones.
- Se publica al registrar y cuando cambia el valor o la escala; un cambio solo de la observación no se publica.
- Si la publicación falla, el valor ya está guardado: se registra el error, sin la observación.
- El motor de riesgo de #56 lee los indicadores vigentes de la ficha. El disparador de PostgreSQL actualiza la revisión de la cola de riesgo en la misma transacción. Si la escritura se revierte, también se revierte el trabajo.
- El cálculo no depende del orden ni de la entrega del evento en memoria. El motor usa los valores de la base de datos y excluye las observaciones.

## Pendiente de otras historias o de producto

Ver `decisions.md`.
