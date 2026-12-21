# UC-063 Consultar el consolidado de seguimiento

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-063
- **Actores:** Administrador, Supervisor, Operador IES, Estudiante
- **Permisos:** `tracking-record:create | tracking-record:review | reports:view`
- **Precondiciones:** Sesión válida y vistas construidas.
- **Endpoint(s):** `GET /api/v1/tracking-records`
- **Funcionalidad:** [record-query](../../features/academic-tracking/record-query.md)

## Escenarios

### Listado

- **Given** fichas en el alcance
- **When** consulta con filtros
- **Then** 200 paginado

### Filtro fuera del alcance

- **Given** operador pide otra IES
- **When** consulta
- **Then** 200 vacío

### Query inválida

- **Given** `limit=101`
- **When** consulta
- **Then** 400
