# Alertas por registros faltantes, avisos y seguimiento (F11)

Complementa `specs/features/risk/spec.md`, que describe las alertas `RISK_ESCALATION` y el cierre manual (`POST /alerts/:id/close`).

## Detección

La API revisa cada 15 minutos (`DETECTION_SWEEP_MS`) cada IES con esquema y no inactiva, en los periodos `OPEN`. Si la IES ya cerró el periodo, sus alertas no se tocan.

| Tipo                  | Causa                                                                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CUTOFF_MISSING`      | Venció la fecha límite efectiva (la prórroga de la IES si es posterior; si no, `gradeDeadline`) y la hoja tiene componentes obligatorios sin corte `SUBMITTED`.                                 |
| `SELF_REPORT_MISSING` | Cerró una ventana de autorreporte (marzo, junio, septiembre o diciembre, con nombre) y no hay autorreporte. No cuentan las ventanas que terminaron antes de la fecha de ingreso del estudiante. |

- `CUTOFF_MISSING`: estudiantes en `ACTIVE` o `SUSPENDED` (suspendidos y congelados) (`RISK_TRACKED_STATUSES`). `SELF_REPORT_MISSING`: solo `ACTIVE`, los únicos que pueden enviar autorreporte; si el estudiante deja de estarlo, su alerta abierta se cierra.
- Hay como máximo una alerta abierta por estudiante, tipo y periodo (índice único parcial). Cada alerta creada deja una fila en `alert_history`.
- Cuando la causa desaparece, la alerta se cierra con `Resolved by the student record.`; si vuelve a aparecer, se abre otra.
- Una alerta cerrada por una persona no se reabre por la misma causa. Se abre otra solo si la causa es posterior al cierre (nueva ventana vencida o nueva fecha límite).

## Avisos por correo

- Cada alerta abierta sin `notified_at` se envía a los administradores y a los operadores activos de la IES. El correo lleva el tipo y el nombre del estudiante, no el motivo (puede describir su bienestar).
- Los avisos pendientes se envían cada 60 segundos (`NOTICE_SWEEP_MS`). La alerta se marca antes de enviar. Cada correo se intenta 3 veces, salvo un rechazo SMTP 5xx; si no llega a nadie, la marca se quita y un barrido posterior lo reintenta. Si llega a alguno, no se repite para los demás. Un recordatorio de autorreporte se registra al enviarse y, si falla, se reintenta una hora después.
- A los estudiantes `ACTIVE` con cuenta y sin autorreporte se les recuerda (en la misma revisión de 15 minutos) al abrir la ventana y otra vez en los últimos 3 días (`SELF_REPORT_REMINDER_DAYS`). `self_report_reminders` evita repetirlos.

## Acciones de seguimiento

| Ruta                                  | Permiso           | Uso                                                                                                                          |
| ------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `GET /alerts/:id/actions`             | `students:view`   | Acciones de la alerta, de la más antigua a la más reciente.                                                                  |
| `POST /alerts/:id/actions`            | `students:manage` | Crea una acción (`description`, `assigneeId?`, `dueDate?`). `409` si la alerta está cerrada.                                 |
| `PATCH /alerts/:id/actions/:actionId` | `students:manage` | Cambia `description`, `assigneeId`, `dueDate` o `status`. `CLOSED` guarda `completedAt`; `OPEN` lo borra.                    |
| `GET /alert-actions`                  | `students:view`   | Tablero paginado. Filtros `status` (por defecto `OPEN`), `overdue=true` e `iesId`. Primero las que tienen fecha más cercana. |

- Un operador solo alcanza las alertas de su IES; fuera de ella responde `404`.
- El responsable debe ser un administrador o un operador activo de esa IES (`400` en otro caso).
- Una acción está vencida (`overdue`) si sigue `OPEN` y su `dueDate` es anterior a hoy en Colombia.
- Crear y cambiar acciones queda en la bitácora (`alert_actions`). No hay `DELETE`.
