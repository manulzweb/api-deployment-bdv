# UC-142 · Consultar evaluaciones de riesgo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- Permisos: `reports:view`
- Precondiciones: Sesión válida.
- Funcionalidad: [Consulta, explicación y recálculo de riesgo](../../features/monitoring/risk-assessments.md)

## Escenarios

### Feliz

- **Given** evaluaciones guardadas
- **When** consulta historial o vigentes
- **Then** 200, con `appliedRules` solo para ADMIN

### Sin evaluación

- **Given** un periodo sin filas
- **When** consulta vigentes
- **Then** 404 `Assessment not found.`

### Otro estudiante

- **Given** un STUDENT
- **When** consulta a otro beneficiario
- **Then** 404

## Endpoints

- [`GET /api/v1/beneficiaries/{beneficiaryId}/risk-assessments`](../../features/monitoring/risk-assessments.md#get-historial)
- [`GET /api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}`](../../features/monitoring/risk-assessments.md#get-vigentes)
