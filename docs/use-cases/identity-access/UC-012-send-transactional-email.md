# UC-012 — Enviar correo transaccional

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: No aplica
- Precondiciones: SMTP configurado.
- Endpoint: no aplica (uso interno)
- Funcionalidad: [email-delivery](../../features/identity-access/email-delivery.md)

## Escenarios

### Envío

- **Dado** un módulo con un destinatario
- **Cuando** llama a `MailService`
- **Entonces** se envía texto y HTML escapado

### Fallo de invitación o recuperación

- **Dado** SMTP caído
- **Cuando** se envía
- **Entonces** el error se registra y la operación principal no falla
