# UC-143 · Consultar la explicación del riesgo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: `students:view`
- Precondiciones: Existe evaluación del periodo.
- Funcionalidad: [Consulta, explicación y recálculo de riesgo](../../features/monitoring/risk-assessments.md)

## Escenarios

### Feliz

- **Given** una evaluación del periodo
- **When** consulta con `periodId`
- **Then** 200 con indicadores, umbrales, aportes y razones críticas

### Falta periodId

- **Given** una petición sin `periodId`
- **When** consulta
- **Then** 400

### Sin permiso

- **Given** un STUDENT
- **When** consulta
- **Then** 403

## Endpoints

- [`GET /api/v1/beneficiaries/{beneficiaryId}/risk-explanations`](../../features/monitoring/risk-assessments.md#get-explicacion)
