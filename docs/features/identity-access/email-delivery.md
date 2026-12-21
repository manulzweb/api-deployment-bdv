# Envío de correo transaccional

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

[UC-012](../../use-cases/identity-access/UC-012-send-transactional-email.md) · identity-access (transversal) · Estado: **Implementado** (el enlace de recuperación llega alterado, F-IAM-001).

## Objetivo

Enviar por SMTP los correos de la plataforma, con el logo incrustado y los valores dinámicos escapados.

## Actores

El sistema (otros módulos). No expone endpoints.

## Precondiciones

`SMTP_HOST` (o `MAIL_HOST`). Alternativas `SMTP_*`/`MAIL_*` para puerto (por defecto 587), usuario, contraseña y remitente ([módulo](../../../app/src/modules/mail/mail.module.ts#L30)).

## Disparador y correos

| Método                                           | Emisor                   | Contenido                                  |
| ------------------------------------------------ | ------------------------ | ------------------------------------------ |
| `sendPasswordRecoveryEmail`                      | `PasswordResetNotifier`  | enlace, 15 minutos                         |
| `sendAccountInvitationEmail`                     | `PasswordLinkInvitation` | enlace, 48 horas                           |
| `sendPeriodDeadlinesEmail`                       | notificaciones           | fechas de corte y límite (hora de Bogotá)  |
| `sendAlertNoticeEmail`                           | notificaciones           | tipo de alerta y estudiante, sin el motivo |
| `sendSelfReportReminderEmail`                    | notificaciones           | ventana abierta y cierre                   |
| `sendReportReadyEmail` / `sendReportFailedEmail` | exportación de reportes  | enlace al reporte                          |

## Ruta feliz

1. El emisor llama al método de [`MailService`](../../../app/src/modules/mail/mail.service.ts#L56).
2. Se escapa el HTML de nombres y datos; los enlaces con contraseña pasan por `encodeURI`.
3. `MailerService.sendMail` envía texto plano, HTML y el adjunto `logo_alcaldia.png` por CID.

## Flujos alternativos

Sin host fuera de producción: `jsonTransport`, el mensaje se construye y **no se envía** (quien llama lo da por enviado).

## Flujos de excepción

| Condición                                                        | Efecto                                                                           | Origen                                                                                          |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Sin host en producción; puerto no válido; usuario sin contraseña | la aplicación no arranca                                                         | [`mail.module.ts`](../../../app/src/modules/mail/mail.module.ts#L47)                            |
| Fallo SMTP                                                       | la promesa se rechaza; cada emisor decide. Invitación y recuperación lo capturan | [`password-link-invitation.ts`](../../../app/src/modules/users/password-link-invitation.ts#L39) |

No hay cola ni reintento en `MailService`.

## Postcondiciones

Correo entregado al servidor SMTP.

## Contrato de API

No aplica: sin endpoints.

## Reglas de negocio

- BR-IAM-038: los valores dinámicos se escapan antes de insertarse en HTML ([`escapeHtml`](../../../app/src/modules/mail/mail.service.ts#L312)).
- BR-IAM-039: TLS obligatorio (implícito en 465, `requireTLS` en el resto), mínimo TLS 1.2 ([módulo](../../../app/src/modules/mail/mail.module.ts#L63)).

## Componentes involucrados

`MailModule` (global), `MailService`, [`formatDeadlineDate`](../../../app/src/modules/mail/deadline-date.formatter.ts#L14).

## Seguridad

Escape HTML y TLS. `describeError` oculta correos, URL y tokens en los logs de quienes capturan errores. El asunto y el texto plano usan valores sin escapar (correcto en texto).

## Persistencia

No aplica: no escribe en la base de datos.

## Diagramas

```mermaid
flowchart LR
  S(["Modulos del sistema"]) --> A["UC-012 Enviar correo"]
```

```mermaid
sequenceDiagram
  participant M as Modulo emisor
  participant S as MailService
  participant T as SMTP
  M->>S: send...Email
  S->>S: escapa y compone
  S->>T: sendMail
  T-->>M: resultado
```

```mermaid
flowchart TD
  A["Arranque"] --> B{"Hay host SMTP"}
  B -- si --> C["Transporte SMTP con TLS"]
  B -- no --> D{"Produccion"}
  D -- si --> E["Error de arranque"]
  D -- no --> F["jsonTransport sin envio"]
```

## Pruebas

- [`mail.service.spec.ts`](../../../app/src/modules/mail/mail.service.spec.ts) (plazos y reportes), [`deadline-date.formatter.spec.ts`](../../../app/src/modules/mail/deadline-date.formatter.spec.ts).
- No cubierto: recuperación, invitación, alerta, recordatorio y la configuración del transporte.

## Trazabilidad

| Comportamiento         | Archivo                                                               | Clase o función | Evidencia            |
| ---------------------- | --------------------------------------------------------------------- | --------------- | -------------------- |
| Transporte             | [mail.module.ts](../../../app/src/modules/mail/mail.module.ts#L24)    | `MailModule`    | sin prueba           |
| Enlaces con contraseña | [mail.service.ts](../../../app/src/modules/mail/mail.service.ts#L246) | `sendLinkEmail` | sin prueba           |
| Escape                 | [mail.service.ts](../../../app/src/modules/mail/mail.service.ts#L312) | `escapeHtml`    | mail.service.spec.ts |
