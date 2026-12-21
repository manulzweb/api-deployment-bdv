# UC-046 Revertir pérdida del beneficio

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-046
- **Actores:** ADMIN, SUPERVISOR
- **Permisos:** `benefit:reverse` (ADMIN también tiene `students:manage`)
- **Precondiciones:** Estado `BENEFIT_LOST`.
- **Endpoints:** `PATCH /api/v1/beneficiaries/{id}/status`
- **Funcionalidad:** [Estados](../../features/beneficiaries/status-lifecycle.md)

## Escenarios

### Feliz

- **Given** un beneficiario `BENEFIT_LOST`
- **When** lo pasa a `SUSPENDED`
- **Then** 200 sin reactivarlo

### Operador

- **Given** un IES_OPERATOR
- **When** intenta revertir
- **Then** 403
