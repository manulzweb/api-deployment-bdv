# UC-045 Cambiar estado

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-045
- **Actores:** ADMIN, IES_OPERATOR
- **Permisos:** `students:manage`
- **Precondiciones:** Transición permitida.
- **Endpoints:** `PATCH /api/v1/beneficiaries/{id}/status`
- **Funcionalidad:** [Estados](../../features/beneficiaries/status-lifecycle.md)

## Escenarios

### Feliz

- **Given** un beneficiario `ACTIVE`
- **When** lo pasa a `SUSPENDED` con motivo y fecha
- **Then** 200, historial y auditoría

### Transición prohibida

- **Given** un beneficiario `ACTIVE`
- **When** lo pasa a `BENEFIT_LOST`
- **Then** 409

### Supervisor

- **Given** un SUPERVISOR
- **When** hace un cambio distinto de la reversión
- **Then** 403
