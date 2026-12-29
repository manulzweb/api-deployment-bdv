# Especificación del plan de condonación (HU-15, BDV-015)

Fuente: diseño funcional, flujo F9 y sección 11. Las evidencias documentales (carga, descarga, hash, versiones y revisión) son de HU-16 (BDV-016); aquí solo se cuentan.

## Datos

- Los planes viven en el esquema de cada IES (`condonation_plans`, `plan_activities`, `activity_executions`, `condonation_plan_versions`, `evidences`), sin `ies_id`. La IES de un plan se resuelve desde `public.v_condonation_plans`, nunca desde la petición.
- El catálogo de actividades es compartido (`public.activity_catalog`). El seed de desarrollo carga Talleres, Ferias, Jornadas de apoyo, Presentación de proyecto académico, Semilleros, Fundaciones y Otra (`is_other`).
- `traffic_light` (`GREEN`, `YELLOW`, `RED`) es la única columna nueva. Una restricción `CHECK` la ata al resultado: solo existe en `COMPLETED`, `PARTIAL` y `NOT_COMPLETED`.
- `isLocked` se deriva del estado (bloqueado fuera de `DRAFT`, `REJECTED`, `RETURNED` y `CORRECTED`) y las horas ejecutadas se suman de `activity_executions`: ninguna de las dos se guarda.

## Requisitos

- `GET /api/v1/condonation-plans/activity-catalog`: actividades activas por nombre, con «Otra» al final. Para los cuatro roles.
- `POST /api/v1/condonation-plans`: crea un plan `DRAFT` para un beneficiario del alcance del operador (solo `IES_OPERATOR`). Exige `endDate > startDate`, el periodo existente, actividades activas del catálogo (al menos una) y descripción si la actividad es «Otra». La intensidad total (`intensityHours`) es la suma de las horas comprometidas. No pide objetivos; `observations` es un texto libre opcional (máximo 5000 caracteres).
- No solapamiento: al crear y al enviar a revisión, el beneficiario no puede tener otro plan `IN_REVIEW`, `APPROVED`, `IN_PROGRESS` o `REPORT_SUBMITTED` con fechas que se crucen (ambos extremos incluidos). Un bloqueo consultivo por beneficiario serializa esas comprobaciones.
- `GET /api/v1/condonation-plans`: lista paginada (`beneficiaryId`, `iesId`, `periodId`, `status`, `year`), la más reciente primero. Un operador ve su IES; un estudiante, solo sus planes.
- `GET /api/v1/condonation-plans/:id`: el plan, sus actividades, `progress` (`completedHours`, `totalIntensityHours`, `completionPercentage`, sin tope en 100) y `evidenceCounts` por estado (`PENDING`, `ACCEPTED`, `REJECTED`), de solo lectura.
- `PATCH /api/v1/condonation-plans/:id`: solo para el operador de la IES, en `DRAFT`, `REJECTED`, `RETURNED` y `CORRECTED`. `activities`, si llega, reemplaza la lista completa; si no, las actividades conservan su id.
- `GET /api/v1/condonation-plans/:id/versions`: historial de versiones, la más reciente primero (`IES_OPERATOR`, `ADMIN`, `SUPERVISOR`).
- `POST /api/v1/condonation-plans/:id/activities`: registra fecha, horas y descripción contra una actividad comprometida, solo en `APPROVED` o `IN_PROGRESS` (`IES_OPERATOR`, `STUDENT`). La primera pasa el plan a `IN_PROGRESS`. Devuelve el consolidado de horas.

### Flujo de estados (F9)

| Paso | Ruta                                                    | Quién                 | Cambio                                                     | Efecto                                                                          |
| ---- | ------------------------------------------------------- | --------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 3    | `POST /:id/submit`                                      | `IES_OPERATOR`        | `DRAFT`/`REJECTED`/`RETURNED`/`CORRECTED` → `IN_REVIEW`    | Bloquea el plan y guarda una versión inmutable; tras un rechazo, `version + 1`. |
| 4    | `POST /:id/review` `{ decision: APPROVE }`              | `ADMIN`, `SUPERVISOR` | `IN_REVIEW` → `APPROVED`                                   | Guarda quién aprueba y cuándo.                                                  |
| 4-5  | `POST /:id/review` `{ decision: REJECT, observations }` | `ADMIN`, `SUPERVISOR` | `IN_REVIEW` → `REJECTED`                                   | Observaciones obligatorias; reabre la edición; suma `rejectionCount`.           |
| 6    | primera ejecución                                       | Sistema               | `APPROVED` → `IN_PROGRESS`                                 | Automático.                                                                     |
| 7    | `POST /:id/submit-report`                               | `IES_OPERATOR`        | `IN_PROGRESS` → `REPORT_SUBMITTED`                         | No admite más ejecuciones.                                                      |
| 8    | `POST /:id/evaluate`                                    | `ADMIN`, `SUPERVISOR` | `REPORT_SUBMITTED` → `COMPLETED`/`PARTIAL`/`NOT_COMPLETED` | Semáforo `GREEN`/`YELLOW`/`RED`. Estados finales.                               |

- Cada cambio del plan espera el turno del beneficiario y vuelve a leer el plan antes de validarlo: dos cambios a la vez se aplican uno tras otro y el segundo valida el estado que dejó el primero (`409` si ya no corresponde).
- El operador es el intermediario de un rechazo (28-12-2026):
  - `POST /:id/return` `{ observations }` (`IES_OPERATOR`): `REJECTED`/`CORRECTED` → `RETURNED`, con lo que el estudiante debe corregir.
  - `POST /:id/submit-correction` `{ observations }` (`STUDENT`): `RETURNED` → `CORRECTED`, con su respuesta para el operador.
  - Hasta que el operador lo devuelve, el estudiante ve el plan rechazado como `IN_REVIEW` y sin observaciones, también en los filtros y en el panel. Ve el contenido, las actividades y la fecha de la última versión enviada, no lo que el operador corrige entretanto. Fuera de `RETURNED` y `CORRECTED` recibe `version: 1` y `rejectionCount: 0`, porque el operador puede corregir y reenviar sin devolver el plan. Los `409` que recibe no nombran el estado, y su riesgo no incluye la dimensión `CONDONATION`. En `REJECTED` y `CORRECTED` no puede subir evidencias.
  - Si el estudiante no responde, el operador puede corregir y reenviar el plan desde `RETURNED`.
- El estudiante no crea planes ni corrige sus datos generales.
- La versión guarda el contenido enviado; la revisión escribe una sola vez su resultado (`APPROVED` o `REJECTED`) y su comentario en esa misma versión.
- Cada creación, edición, cambio de estado y ejecución queda en la bitácora, en la misma transacción.

## Permisos

- Crear, corregir y devolver al estudiante: `plan:edit` (operador).
- Enviar la corrección de un plan devuelto: `plan:activities:record`, solo `STUDENT`.
- Enviar a revisión y presentar el informe: `plan:edit`.
- Revisar y evaluar: `plan:approve`.
- Registrar ejecuciones: `plan:activities:record`. `IES_OPERATOR` recibe este permiso (F9 paso 6).
- Consultar: `plan:edit`, `plan:approve` o `plan:activities:record`.

## Criterios de aceptación

- Entrada no válida o con campos desconocidos, fechas desordenadas, actividad inexistente o inactiva, «Otra» sin descripción o rechazo sin observaciones: `400`.
- Sin sesión: `401`. Sin permiso: `403`.
- Plan, beneficiario, periodo o actividad comprometida inexistente o fuera del alcance: `404`.
- Paso fuera del orden de F9, edición de un plan bloqueado, ejecución fuera de `APPROVED`/`IN_PROGRESS`, fechas solapadas o estado cambiado por otra petición: `409`.

## Acta de cierre (F9, paso 9)

- `POST /condonation-plans/:id/close` requiere administrador, `reason` y confirmación explícita `requirementsVerified: true` de los requisitos institucionales. El cierre mantiene al egresado en `GRADUATED` y cambia su causa de `GRADUATION` a `CONDONATION`, guarda el acta en `condonation_closures` (quién cerró, cuándo, motivo, horas ejecutadas y comprometidas y evidencias aceptadas), añade la fila `GRADUATED` → `GRADUATED` con causa `CONDONATION` al historial de estados y registra la bitácora en la misma transacción. El cambio de causa es comparar-y-fijar bajo el bloqueo por beneficiario: un segundo intento o uno concurrente devuelve 409.
- Criterio provisional de cierre sujeto a validación del programa. Todos los planes del beneficiario en esa IES deben estar cumplidos o anulados. El plan de cierre requiere todas las horas, al menos una evidencia aceptada y ninguna pendiente. Una evidencia rechazada anterior no anula una corrección aceptada.
- `GET /condonation-plans/:id/closure` devuelve el acta estructurada con estudiante, periodo, plan, responsable, motivo y fecha de expedición. Aplica el alcance de la consulta del plan. Solo devuelve el acta abierta; sin ella (nunca cerrado o reabierto) responde 404.
- `POST /condonation-plans/:id/reopen` requiere `ADMIN` o `SUPERVISOR` y `reason`. Sella el acta (quién, cuándo y por qué reabre), devuelve la causa del egresado de `CONDONATION` a `GRADUATION` (el estado sigue en `GRADUATED`), escribe el historial y la bitácora en la misma transacción. Sin acta abierta, o si otra petición ya reabrió: 409. Se puede volver a cerrar después, con un acta nueva.
- `POST /condonation-plans/:id/annul` requiere `ADMIN` o `SUPERVISOR` y `reason`. Cualquier plan que no esté `COMPLETED` ni `ANNULLED` pasa a `ANNULLED` (estado final, sin semáforo, con el motivo en `reviewNotes`), deja de contar como plan activo para el solapamiento y no bloquea el cierre. Auditado; 409 si el plan es `COMPLETED`, ya está anulado o cambió mientras tanto.

## Pendiente o fuera de alcance

- Evidencias (HU-16): carga, descarga, hash, versiones y revisión. Este módulo solo las cuenta.
- «Solicitar ajustes» (F9 paso 4) se trata como un rechazo.
- La ruta del catálogo cuelga de `/condonation-plans` por decisión del equipo, aunque `AGENTS.md` §5 pide un recurso propio para los nombres fijos.
- En producción el catálogo necesita una carga de datos propia: el seed solo corre en desarrollo y pruebas.
