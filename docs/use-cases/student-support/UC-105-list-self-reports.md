# UC-105 Listar autorreportes

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-105
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permiso:** `reports:view`
- **Precondiciones:** Sesión vigente; sesión JWT vigente.

## Escenarios

### Feliz

- **Given** reportes en alcance
- **When** lista con filtros
- **Then** 200 sin respuestas

### Otra IES

- **Given** un operador
- **When** filtra una IES ajena
- **Then** página vacía

### Fechas invertidas

- **Given** cualquier usuario
- **When** envía dateFrom posterior a dateTo
- **Then** 400

## Endpoints

- `GET /api/v1/self-reports`

Contrato y flujos: [funcionalidad](../../features/student-support/self-report-queries.md).
