# UC-106 Ver el detalle de un autorreporte

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-106
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- **Permiso:** `reports:view`
- **Precondiciones:** Reporte existente en alcance; sesión JWT vigente.

## Escenarios

### ADMIN

- **Given** un reporte
- **When** abre el detalle
- **Then** ve versión, puntajes y respuestas

### Operador o supervisor

- **Given** un reporte en alcance
- **When** abre el detalle
- **Then** ve la tendencia, con form y answers nulos

### Ajeno

- **Given** un reporte fuera de alcance
- **When** lo pide
- **Then** 404

## Endpoints

- `GET /api/v1/self-reports/{id}`

Contrato y flujos: [funcionalidad](../../features/student-support/self-report-queries.md).
