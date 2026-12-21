# UC-041 Listar beneficiarios

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

- **ID:** UC-041
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR
- **Permisos:** `students:view`
- **Precondiciones:** Sesión válida.
- **Endpoints:** `GET /api/v1/beneficiaries`
- **Funcionalidad:** [Consulta](../../features/beneficiaries/search-and-detail.md)

## Escenarios

### Feliz

- **Given** beneficiarios en el alcance
- **When** consulta con filtros válidos
- **Then** 200 paginado

### Otra IES

- **Given** un operador
- **When** filtra por una IES ajena
- **Then** 200 con página vacía

### Query inválido

- **Given** `limit=101`
- **When** consulta
- **Then** 400
