# UC-149 · Abrir, actualizar o cerrar la alerta de riesgo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Sistema
- Permisos: ninguno (proceso interno o cualquier autenticado)
- Precondiciones: Un cálculo de riesgo produjo filas nuevas.
- Funcionalidad: [Alertas y su ciclo de vida](../../features/monitoring/alerts.md)

## Escenarios

### Apertura

- **Given** riesgo `MODERATE` o `HIGH` sin alerta
- **When** se calcula
- **Then** se crea la alerta con historial

### Recuperación

- **Given** una alerta abierta
- **When** el general baja a `LOW` sin críticas
- **Then** se cierra con `Overall risk decreased.`

### Descartada

- **Given** una alerta cerrada por una persona
- **When** se recalcula sin empeorar
- **Then** no se reabre

## Endpoints

Sin endpoint: proceso interno.
