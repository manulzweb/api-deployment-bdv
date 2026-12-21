# UC-157 · Notificar plazos al abrir un periodo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: ninguno (proceso interno o cualquier autenticado)
- Precondiciones: Se publica `academic-period.opened`.
- Funcionalidad: [Notificaciones por correo y eventos](../../features/monitoring/notifications.md)

## Escenarios

### Feliz

- **Given** operadores activos
- **When** se abre el periodo
- **Then** cada uno recibe el calendario de su IES

### Fallo parcial

- **Given** un envío falla
- **When** se notifica
- **Then** los demás se envían y se registra el total de fallos

## Endpoints

Sin endpoint: proceso interno.
