# UC-156 · Recordar autorreportes

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: ninguno (proceso interno o cualquier autenticado)
- Precondiciones: Ventana de autorreporte abierta.
- Funcionalidad: [Notificaciones por correo y eventos](../../features/monitoring/notifications.md)

## Escenarios

### Apertura

- **Given** estudiante sin enviar
- **When** corre el barrido
- **Then** un recordatorio `OPENING`

### Cierre

- **Given** quedan 3 días o menos
- **When** corre
- **Then** un recordatorio `CLOSING`

## Endpoints

Sin endpoint: proceso interno.
