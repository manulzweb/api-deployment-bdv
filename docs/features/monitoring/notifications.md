# Notificaciones por correo y eventos

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-155](../../use-cases/monitoring/UC-155-notify-new-alerts.md), [UC-156](../../use-cases/monitoring/UC-156-remind-self-reports.md), [UC-157](../../use-cases/monitoring/UC-157-notify-period-deadlines.md)
- Nombre: Notificaciones por correo y eventos
- Dominio: monitoring (notifications, mail)
- Estado: Implementado

## Objetivo

Avisar por correo de alertas nuevas, ventanas de autorreporte y plazos al abrir un periodo. Incluye el consumo de eventos de dominio del módulo.

## Actores

Sistema; destinatarios: IES_OPERATOR, ADMIN, STUDENT.

## Precondiciones

Usuarios activos; servidor de correo configurado (sin él se registra el fallo).

## Disparador

Temporizador de 60 s (alertas), temporizador de 15 min (recordatorios) y evento `academic-period.opened`.

## Ruta feliz

Alertas ([`alert-notice.service.ts:26`](../../../app/src/modules/notifications/alert-notice.service.ts#L26)):

1. Hasta 25 alertas `OPEN` sin `notified_at` por IES, más antiguas primero.
2. Destinatarios: administradores y operadores de la IES activos.
3. `claimAlert` marca la fecha de forma condicional y luego envía un correo por destinatario.

Recordatorios ([`alert-notice.service.ts:45`](../../../app/src/modules/notifications/alert-notice.service.ts#L45)): por ventana abierta con nombre, `CLOSING` si faltan 3 días o menos, si no `OPENING`; estudiantes `ACTIVE` sin autorreporte ni recordatorio de ese tipo y con cuenta activa; `claimReminder` inserta en `self_report_reminders` antes de enviar.

Plazos ([`period-deadline-notifier.ts:26`](../../../app/src/modules/notifications/period-deadline-notifier.ts#L26)):

1. El ciclo de vida de periodos publica `academic-period.opened` ([`period-lifecycle.service.ts:64`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L64)).
2. El suscriptor lanza el envío sin esperar.
3. Lee periodo y operadores activos de IES no inactivas; resuelve el calendario de cada IES y envía en lotes de 10.

## Flujos alternativos

- Sin destinatarios de alerta: la alerta queda marcada igualmente.
- Escalada de riesgo: `notified_at` vuelve a `null` y se reanuncia.
- Los recordatorios se envían aunque la IES haya cerrado el periodo (F-MON-009).
- Sin ventanas por modelo: se usan las ventanas generales del periodo.

Eventos: el bus es `InProcessEventPublisher`, en memoria, con entrega secuencial y errores capturados por manejador ([`in-process-event-publisher.ts:23`](../../../app/src/common/ports/in-process-event-publisher.ts#L23)). Este dominio solo se suscribe a `academic-period.opened`.

## Flujos de excepción

| Condición                                | Efecto                                                  | Origen                                                                                                     |
| ---------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Fallo de envío (alerta, recordatorio)    | Aviso `Could not send the email of ...`; sin reintento  | [`alert-notice.service.ts:73`](../../../app/src/modules/notifications/alert-notice.service.ts#L73)         |
| Fallo de plazos en algunos destinatarios | Log `Failed to send n of m period deadline emails: ...` | [`period-deadline-notifier.ts:80`](../../../app/src/modules/notifications/period-deadline-notifier.ts#L80) |
| Fallo previo al envío de plazos          | Log `Period deadline notices failed: ...`               | [`period-deadline-notifier.ts:41`](../../../app/src/modules/notifications/period-deadline-notifier.ts#L41) |

## Postcondiciones

Alertas y recordatorios marcados. No hay registro de entrega.

## Contrato de API

No aplica: sin endpoints.

## Reglas de negocio

| ID         | Regla                                                                                                                                        | Código                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| BR-MON-042 | Cada 60 s se anuncian hasta 25 alertas abiertas pendientes por IES a operadores activos de la IES y administradores activos.                 | [`alert-notice.service.ts:26`](../../../app/src/modules/notifications/alert-notice.service.ts#L26)         |
| BR-MON-043 | La alerta se marca notificada antes de enviar; un fallo de correo se registra y no se reintenta.                                             | [`alert-notice.service.ts:31`](../../../app/src/modules/notifications/alert-notice.service.ts#L31)         |
| BR-MON-044 | El correo de alerta incluye nombre del estudiante y tipo, nunca la razón.                                                                    | [`mail.service.ts:149`](../../../app/src/modules/mail/mail.service.ts#L149)                                |
| BR-MON-045 | Un recordatorio por ventana y tipo (`OPENING`, `CLOSING` en los últimos 3 días) a estudiantes `ACTIVE` con cuenta activa que no han enviado. | [`alert-notice.service.ts:45`](../../../app/src/modules/notifications/alert-notice.service.ts#L45)         |
| BR-MON-046 | Al abrir un periodo se envían los plazos a cada operador activo de IES no inactiva, en lotes de 10 y sin bloquear la respuesta.              | [`period-deadline-notifier.ts:26`](../../../app/src/modules/notifications/period-deadline-notifier.ts#L26) |

## Componentes involucrados

[`notifications.module.ts`](../../../app/src/modules/notifications/notifications.module.ts), [`period-deadline-notifier.ts`](../../../app/src/modules/notifications/period-deadline-notifier.ts), [`alert-notice.service.ts`](../../../app/src/modules/notifications/alert-notice.service.ts), [`prisma-notice.dao.ts`](../../../app/src/modules/notifications/dao/prisma-notice.dao.ts), [`prisma-deadline-recipient.dao.ts`](../../../app/src/modules/notifications/dao/prisma-deadline-recipient.dao.ts), [`mail.service.ts:149`](../../../app/src/modules/mail/mail.service.ts#L149).

## Seguridad

El correo de alerta lleva nombre del estudiante y tipo, sin razón; el HTML escapa los textos ([`mail.service.ts:179`](../../../app/src/modules/mail/mail.service.ts#L179)). Todos los ADMIN reciben todas las alertas. No se audita el envío. Pérdida de avisos posible (F-MON-005, F-MON-019).

## Persistencia

`<ies>.alerts.notified_at`, `<ies>.self_report_reminders` (PK compuesta), `public.user`. Las marcas condicionales evitan duplicados entre instancias. El aviso de plazos no persiste estado.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["Sistema"])
  UC155["UC-155 Notificar alertas por correo"]
  A0 --> UC155
  UC156["UC-156 Recordar autorreportes"]
  A0 --> UC156
  UC157["UC-157 Notificar plazos al abrir un periodo"]
  A0 --> UC157
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  participant P as PeriodLifecycle
  participant B as EventBus
  participant N as PeriodDeadlineNotifier
  participant M as MailService
  P->>B: publish academic-period.opened
  B->>N: handler
  N-->>B: resuelve de inmediato
  N->>N: periodo, operadores, calendarios
  N->>M: sendPeriodDeadlinesEmail en lotes
```

### Actividad

```mermaid
flowchart TD
  A["Tick 60 s"] --> B["Alertas pendientes por IES"]
  B --> C{"Marcada ahora?"}
  C -- "No" --> Z["Saltar"]
  C -- "Si" --> D["Enviar a cada destinatario"]
  D --> E{"Falla?"}
  E -- "Si" --> F["Registrar aviso"]
```

### Estados

No aplica: la funcionalidad no tiene ciclo de vida propio.

## Pruebas

Existentes: [`period-deadline-notifier.spec.ts`](../../../app/src/modules/notifications/period-deadline-notifier.spec.ts), [`notifications.e2e-spec.ts`](../../../app/test/notifications.e2e-spec.ts) (apertura y fallo SMTP), [`alerts.integration-spec.ts:209`](../../../app/test/alerts.integration-spec.ts#L209) (recordatorios únicos, marca sin SMTP).

No cubierto: destinatarios y contenido del correo de alerta, renotificación, lote de 25, IES inactiva.

## Trazabilidad

| Comportamiento  | Archivo                                                                                                    | Clase o función     | Evidencia   |
| --------------- | ---------------------------------------------------------------------------------------------------------- | ------------------- | ----------- |
| Aviso de alerta | [`alert-notice.service.ts:26`](../../../app/src/modules/notifications/alert-notice.service.ts#L26)         | `announceAlerts`    | integración |
| Recordatorio    | [`alert-notice.service.ts:45`](../../../app/src/modules/notifications/alert-notice.service.ts#L45)         | `remindSelfReports` | integración |
| Plazos          | [`period-deadline-notifier.ts:47`](../../../app/src/modules/notifications/period-deadline-notifier.ts#L47) | `notify`            | spec, e2e   |
