# UC-155 · Notificar alertas por correo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: ninguno (proceso interno o cualquier autenticado)
- Precondiciones: Alertas `OPEN` con `notified_at` nulo.
- Funcionalidad: [Notificaciones por correo y eventos](../../features/monitoring/notifications.md)

## Escenarios

### Feliz

- **Given** una alerta pendiente
- **When** corre el barrido de avisos
- **Then** se marca y se envía un correo por destinatario

### SMTP caído

- **Given** el envío falla
- **When** corre
- **Then** se registra el aviso y no se reintenta

## Endpoints

Sin endpoint: proceso interno.
