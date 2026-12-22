# Decisiones pendientes de beneficiarios (HU-06)

Lo que esta historia no puede decidir sola. Cada punto indica el comportamiento actual, que sigue vigente hasta que se apruebe un cambio. Las reglas generales están en [spec.md](spec.md) y la carga masiva en [import.md](import.md).

## Cambios de estado (BEN-T007), para el Product Owner

Comportamiento verificado hoy: la matriz de la sección 5.1 está probada en sus 49 combinaciones. Cada cambio exige `students:manage` (el supervisor recibe `403` y el operador fuera de su IES, `404`), un motivo y `effectiveDate`. Guarda el historial con el responsable y la bitácora en la misma transacción. Dos cambios simultáneos no se pisan: el segundo recibe `409`. Las cuentas solo se tocan al cambiar el correo; el estado no las modifica.

| Tema                                | Comportamiento actual                                                                                           | Recomendación                                                                                                                                        | Alternativas                                                                             | Consecuencias                                                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pedir el mismo estado               | Se rechaza con `409`.                                                                                           | Mantener el `409`: un cambio sin efecto ensucia el historial y la bitácora.                                                                          | Responder `200` sin escribir nada (idempotente); o guardar una fila nueva con el motivo. | Con `200` sin escritura, un reintento del frontend no da error. Guardar una fila sirve para anotar una ratificación, pero duplica la historia.   |
| `effectiveDate` futura              | Se acepta cualquier fecha válida y el cambio rige de inmediato.                                                 | Rechazar fechas futuras (`400`) hasta que exista un proceso que aplique cambios programados.                                                         | Aceptarlas y aplicarlas con una tarea programada.                                        | Hoy un estado con fecha futura ya está vigente, lo que contradice la fecha. Programar cambios requiere una tarea periódica y otra historia.      |
| `effectiveDate` retroactiva         | Se acepta y solo se registra; no recalcula nada.                                                                | Aceptarla con un límite (por ejemplo, no anterior a `admissionDate` ni al último cambio).                                                            | Sin límite (como hoy); o prohibirla.                                                     | Sin límite, una fecha anterior al último cambio desordena el historial. Si debe afectar a fichas de periodos cerrados, lo decide HU-08.          |
| Cambio de programa, IES o semestre  | El administrador corrige programa y semestre en la misma IES con motivo. El traslado entre IES queda pendiente. | Un flujo propio de traslado: nuevo programa activo, semestre dentro de su duración y, entre IES, mover el registro de esquema con su historial.      | Permitirlo en la edición normal.                                                         | Entre IES exige mover filas entre esquemas y el índice público; afecta a fichas y modelo de calificación (HU-03, HU-08). Es una historia aparte. |
| Efectos en fichas de seguimiento    | El cambio de estado no toca las fichas.                                                                         | Publicar `beneficiary.status-changed` (ver abajo) y que HU-08 decida qué pasa con las fichas abiertas.                                               | Que HU-06 cierre o cree fichas directamente.                                             | Si HU-06 tocara las fichas, duplicaría reglas de HU-08.                                                                                          |
| Efectos en la cuenta del estudiante | La cuenta sigue activa en todos los estados.                                                                    | Que `WITHDRAWN` (retiro o pérdida) y `GRADUATED` con causa `CONDONATION` desactiven la cuenta mediante HU-21 (que ya revoca sesiones al desactivar). | Mantenerla activa (puede consultar su historia).                                         | Desactivarla impide los autorreportes de HU-14; mantenerla deja acceso a alguien que ya no es beneficiario.                                      |
| Efectos en el riesgo                | Ninguno: no hay motor de riesgo.                                                                                | Que el motor de riesgo consuma `beneficiary.status-changed`.                                                                                         | —                                                                                        | No se inventan puntuaciones ni resultados.                                                                                                       |

## Eventos propuestos (BEN-T012)

No hay consumidores acordados, así que no se publica ningún evento todavía. Existen `EventPublisher` y `EventSubscriber` en proceso (`common/ports`), que HU-05 ya usa para `academic-period.opened`.

| Evento                       | Cuándo                                   | Carga propuesta                                                                      | Consumidores posibles                                     |
| ---------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| `beneficiary.registered`     | Después del commit del alta.             | `{ beneficiaryId, iesId, programId, cohortYear, occurredAt }`, sin datos personales. | HU-08: abrir la ficha si hay un periodo abierto.          |
| `beneficiary.status-changed` | Después del commit del cambio de estado. | `{ beneficiaryId, iesId, from, to, effectiveDate, occurredAt }`.                     | HU-08 (fichas abiertas), motor de riesgo, HU-21 (cuenta). |

Garantías y límites:

- Se publican después del commit: un alta revertida nunca se anuncia.
- El publicador en proceso no es duradero: si el proceso cae entre el commit y la publicación, el evento se pierde sin aviso. Si un consumidor no puede tolerarlo, hace falta una tabla de salida (outbox) en la misma transacción, con una migración y un despachador, y se decide en esa historia.
- Un consumidor debe ser idempotente (por ejemplo, HU-08 no crea una segunda ficha del mismo beneficiario y periodo), porque una recuperación puede volver a entregar el evento.
- Recuperación sin eventos: HU-08 ya crea fichas al abrir cada periodo y a pedido, así que un evento perdido solo retrasa la ficha hasta esa acción.
- No se modifican fichas de periodos cerrados ni se escriben resultados de riesgo.

## Orden de la bitácora (infraestructura compartida)

Defecto confirmado, fuera del alcance de HU-06: `PrismaAuditLogger` inserta en `public.audit_logs` sin `created_at`, que toma `CURRENT_TIMESTAMP`, es decir, la hora de inicio de la transacción. La consulta de la bitácora ordena por `created_at` descendente y desempata por `id`, que es un UUID aleatorio. Dos ediciones serializadas por el bloqueo de fila pueden quedar en orden inverso (la que esperó empezó antes) y los empates se ordenan al azar. Las pruebas de HU-06 reconstruyen el orden por los valores, no por la hora.

Propuesta para el responsable de la auditoría (HU-22), con migración coordinada:

1. Cambiar el valor por defecto a `clock_timestamp()`, la hora real de la inserción.
2. Agregar una columna de secuencia (`bigint generated always as identity`) y ordenar por `created_at` y luego por esa secuencia, en lugar del UUID.

Ninguna de las dos se aplica desde HU-06 porque cambian un módulo compartido y su contrato de lectura.

## Dependencias de otras historias

- HU-21 y HU-24: el cambio de correo ya invalida enlaces y sesiones desde HU-06 con sus tablas, sin cambiar better-auth. Si HU-21 cambia el formato del enlace de invitación (hoy el token `reset-password:` de better-auth con el id de la cuenta como valor), debe mantener esa invalidación.
- **Bloqueo de seguridad en HU-24 (no corregible desde HU-06):** `POST /auth/request-password-reset` de better-auth busca la cuenta por correo, inserta el token y envía el enlace a la dirección que leyó al principio. Si un cambio de correo se confirma entre la búsqueda y la inserción, el token nace después de la revocación y llega válido a la dirección anterior. Ventana: milisegundos, y exige que la persona de la dirección anterior pida la recuperación justo en ese instante. Gravedad: media (toma de la cuenta por quien controla el correo anterior). Cambio mínimo, en `PasswordResetHooks.sendResetPassword` (HU-24) o en la configuración de better-auth: leer la cuenta con `FOR SHARE`, comparar su correo con el del enlace y, si difiere, borrar ese token y no enviar. Pruebas: el mismo patrón determinista de `beneficiaries.integration-spec.ts` («racing the asynchronous invitation»), con la recuperación en lugar de la invitación.
- HU-08 y el motor de riesgo: eventos de arriba.
- HU-22: orden de la bitácora.
- Frontend: cambios de plantilla y manejo del `429`, en [import.md](import.md#coordinación-con-el-frontend).
