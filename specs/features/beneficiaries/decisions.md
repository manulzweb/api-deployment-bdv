# Decisiones pendientes de beneficiarios (HU-06)

Lo que esta historia no puede decidir sola. Cada punto indica el comportamiento actual, que sigue vigente hasta que se apruebe un cambio. Las reglas generales están en [spec.md](spec.md) y la carga masiva en [import.md](import.md).

## Cambios de estado (BEN-T007), para el Product Owner

Comportamiento verificado hoy: la matriz de la sección 5.1 está probada en sus 49 combinaciones. Cada cambio exige `students:manage` (el supervisor recibe `403` y el operador fuera de su IES, `404`), un motivo y `effectiveDate`. Guarda el historial con el responsable y la bitácora en la misma transacción. Dos cambios simultáneos no se pisan: el segundo recibe `409`. Las cuentas solo se tocan al cambiar el correo; el estado no las modifica.

| Tema                                | Comportamiento actual                                                                                                                     | Recomendación                                                                                                                                        | Alternativas                                                                             | Consecuencias                                                                                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pedir el mismo estado               | Se rechaza con `409`.                                                                                                                     | Mantener el `409`: un cambio sin efecto ensucia el historial y la bitácora.                                                                          | Responder `200` sin escribir nada (idempotente); o guardar una fila nueva con el motivo. | Con `200` sin escritura, un reintento del frontend no da error. Guardar una fila sirve para anotar una ratificación, pero duplica la historia.   |
| `effectiveDate` futura              | Se acepta cualquier fecha válida y el cambio rige de inmediato.                                                                           | Rechazar fechas futuras (`400`) hasta que exista un proceso que aplique cambios programados.                                                         | Aceptarlas y aplicarlas con una tarea programada.                                        | Hoy un estado con fecha futura ya está vigente, lo que contradice la fecha. Programar cambios requiere una tarea periódica y otra historia.      |
| `effectiveDate` retroactiva         | Se acepta y solo se registra; no recalcula nada.                                                                                          | Aceptarla con un límite (por ejemplo, no anterior a `admissionDate` ni al último cambio).                                                            | Sin límite (como hoy); o prohibirla.                                                     | Sin límite, una fecha anterior al último cambio desordena el historial. Si debe afectar a fichas de periodos cerrados, lo decide HU-08.          |
| Cambio de programa, IES o semestre  | El administrador corrige programa y semestre en la misma IES con motivo. El traslado entre IES queda pendiente.                           | Un flujo propio de traslado: nuevo programa activo, semestre dentro de su duración y, entre IES, mover el registro de esquema con su historial.      | Permitirlo en la edición normal.                                                         | Entre IES exige mover filas entre esquemas y el índice público; afecta a fichas y modelo de calificación (HU-03, HU-08). Es una historia aparte. |
| Efectos en fichas de seguimiento    | Resuelto en BEN-T012: HU-08 consume `beneficiary.status-changed` y cierra o reanuda las fichas abiertas (ver abajo).                      | Mantener.                                                                                                                                            | —                                                                                        | HU-06 no toca las fichas.                                                                                                                        |
| Efectos en la cuenta del estudiante | La cuenta sigue activa en todos los estados.                                                                                              | Que `WITHDRAWN` (retiro o pérdida) y `GRADUATED` con causa `CONDONATION` desactiven la cuenta mediante HU-21 (que ya revoca sesiones al desactivar). | Mantenerla activa (puede consultar su historia).                                         | Desactivarla impide los autorreportes de HU-14; mantenerla deja acceso a alguien que ya no es beneficiario.                                      |
| Efectos en el riesgo                | El motor ya descarta los trabajos de quien no está `ACTIVE` ni `SUSPENDED`; el alta abre la ficha que encola el riesgo inicial `NO_DATA`. | Mantener.                                                                                                                                            | —                                                                                        | No se inventan puntuaciones ni resultados.                                                                                                       |

## Eventos publicados (BEN-T012)

`BeneficiariesService` publica por `EventPublisher` (en proceso, `common/ports`) y HU-08 los consume con `EventSubscriber` en `BeneficiaryEventsListener`.

| Evento                       | Cuándo                                                                       | Carga                                                                                        | Consumidor                                      |
| ---------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `beneficiary.registered`     | Después del commit del alta (manual o carga masiva).                         | `{ beneficiaryId, iesId, programId, cohortYear, userId, occurredAt }`, sin datos personales. | HU-08: abre la ficha si hay un periodo abierto. |
| `beneficiary.status-changed` | Después del commit del cambio de estado (`PATCH /beneficiaries/:id/status`). | `{ beneficiaryId, iesId, from, to, effectiveDate, userId, occurredAt }`.                     | HU-08: cierra o reanuda las fichas abiertas.    |

Efectos en las fichas de los periodos abiertos donde la IES puede escribir notas:

| Estado actual                         | Efecto                                                                                                                                                     |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUSPENDED`, `WITHDRAWN`, `GRADUATED` | La ficha pendiente pasa a `CLOSED` sin escribir notas ni estado académico (queda congelada). Una ficha ya cerrada no cambia.                               |
| `ACTIVE`                              | Si falta la ficha, se abre con el modelo vigente (programa y, si no hay, IES). Una ficha cerrada sin nota final pasa a `CORRECTION_PENDING` con un motivo. |

Decisiones y límites:

- `TrackingRecordStatus` no tiene un estado «congelada»; para no cambiar el contrato ni los enumerados se usa `CLOSED`. Un cierre regular exige nota final, así que `CLOSED` sin nota final identifica el cierre por estado y es lo único que `ACTIVE` reabre. La migración `20261222090000_close_sheets_of_inactive_beneficiaries` solo exime del requisito de notas pendientes a la ficha de quien no está `ACTIVE`.
- El consumidor decide por el estado actual del beneficiario, no por la carga: un evento repetido, tardío o desordenado converge al mismo resultado. Cada cambio de ficha es una transacción con bloqueo de fila y bitácora `STATUS_CHANGE`.
- Se publican después del commit. El publicador en proceso no es duradero: si el proceso cae entre el commit y la publicación, el evento se pierde sin aviso; la ficha de un alta se genera igual al abrir el siguiente periodo. Un cierre perdido se corrige al repetir el cambio de estado. Si hace falta garantía, se necesita una tabla de salida (outbox) y se decide aparte.
- Un fallo del consumidor se registra y no deshace el cambio de estado.
- No se modifican fichas de periodos cerrados ni se escriben resultados de riesgo; la ficha encola la evaluación y el motor deriva `NO_DATA` de las fuentes.
- `BeneficiaryPromotionService.graduate` corre dentro de la transacción de la promoción y no publica el evento.

## Orden de la bitácora (infraestructura compartida)

Defecto confirmado, fuera del alcance de HU-06: `PrismaAuditLogger` inserta en `public.audit_logs` sin `created_at`, que toma `CURRENT_TIMESTAMP`, es decir, la hora de inicio de la transacción. La consulta de la bitácora ordena por `created_at` descendente y desempata por `id`, que es un UUID aleatorio. Dos ediciones serializadas por el bloqueo de fila pueden quedar en orden inverso (la que esperó empezó antes) y los empates se ordenan al azar. Las pruebas de HU-06 reconstruyen el orden por los valores, no por la hora.

Propuesta para el responsable de la auditoría (HU-22), con migración coordinada:

1. Cambiar el valor por defecto a `clock_timestamp()`, la hora real de la inserción.
2. Agregar una columna de secuencia (`bigint generated always as identity`) y ordenar por `created_at` y luego por esa secuencia, en lugar del UUID.

Ninguna de las dos se aplica desde HU-06 porque cambian un módulo compartido y su contrato de lectura.

## Dependencias de otras historias

- HU-21 y HU-24: el cambio de correo ya invalida enlaces y sesiones desde HU-06 con sus tablas, sin cambiar better-auth. Si HU-21 cambia el formato del enlace de invitación (hoy el token `reset-password:` de better-auth con el id de la cuenta como valor), debe mantener esa invalidación.
- **Bloqueo de seguridad en HU-24 (no corregible desde HU-06):** `POST /auth/request-password-reset` de better-auth busca la cuenta por correo, inserta el token y envía el enlace a la dirección que leyó al principio. Si un cambio de correo se confirma entre la búsqueda y la inserción, el token nace después de la revocación y llega válido a la dirección anterior. Ventana: milisegundos, y exige que la persona de la dirección anterior pida la recuperación justo en ese instante. Gravedad: media (toma de la cuenta por quien controla el correo anterior). Cambio mínimo, en `PasswordResetHooks.sendResetPassword` (HU-24) o en la configuración de better-auth: leer la cuenta con `FOR SHARE`, comparar su correo con el del enlace y, si difiere, borrar ese token y no enviar. Pruebas: el mismo patrón determinista de `beneficiaries.integration-spec.ts` («racing the asynchronous invitation»), con la recuperación en lugar de la invitación.
- HU-08 y el motor de riesgo: eventos de arriba (ya consumidos por HU-08).
- HU-22: orden de la bitácora.
- Frontend: cambios de plantilla y manejo del `429`, en [import.md](import.md#coordinación-con-el-frontend).
