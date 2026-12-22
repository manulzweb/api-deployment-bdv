# UC-042 Ver detalle de un beneficiario

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-042
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR
- **Permisos:** `students:view`
- **Precondiciones:** El beneficiario existe.
- **Endpoints:** `GET /api/v1/beneficiaries/{id}`
- **Funcionalidad:** [Consulta](../../features/beneficiaries/search-and-detail.md)

## Escenarios

### Feliz

- **Given** un beneficiario del alcance
- **When** lo consulta por id
- **Then** 200

### Inaccesible

- **Given** un beneficiario de otra IES o inexistente
- **When** lo consulta
- **Then** 404
