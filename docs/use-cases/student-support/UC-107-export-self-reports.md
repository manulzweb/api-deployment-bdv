# UC-107 Exportar autorreportes a XLSX

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

- **ID:** UC-107
- **Actores:** ADMIN, SUPERVISOR, IES_OPERATOR
- **Permiso:** `export`
- **Precondiciones:** Sesión vigente; sesión JWT vigente.

## Escenarios

### Resumen

- **Given** reportes en alcance
- **When** exporta
- **Then** recibe XLSX y queda auditado

### Detallado sin ADMIN

- **Given** un operador
- **When** pide DETAILED
- **Then** 403

### Demasiadas filas

- **Given** más de 10000 coincidencias
- **When** exporta
- **Then** 400

## Endpoints

- `GET /api/v1/self-report-exports`

Contrato y flujos: [funcionalidad](../../features/student-support/self-report-export.md).
