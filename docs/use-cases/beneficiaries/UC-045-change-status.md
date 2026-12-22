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
- **When** lo pasa a `SUSPENDED` con causa (`SUSPENSION` o `DEFERRAL`), motivo y fecha
- **Then** 200, historial (con la causa) y auditoría

### Sin causa

- **Given** un beneficiario `ACTIVE`
- **When** lo pasa a `WITHDRAWN` sin `cause`, o con una causa de otro estado
- **Then** 400

### Transición prohibida

- **Given** un beneficiario `ACTIVE`
- **When** lo pasa a `WITHDRAWN` con causa `BENEFIT_LOSS` (la pérdida solo sigue a una suspensión)
- **Then** 409

### Operador sin la vía de la Secretaría

- **Given** un IES_OPERATOR
- **When** registra una pérdida del beneficio (`BENEFIT_LOSS`) o un egreso (`GRADUATED`)
- **Then** 403; el egreso del operador solo ocurre por la promoción (UC-047)

### Supervisor

- **Given** un SUPERVISOR
- **When** hace un cambio distinto de la reversión
- **Then** 403
