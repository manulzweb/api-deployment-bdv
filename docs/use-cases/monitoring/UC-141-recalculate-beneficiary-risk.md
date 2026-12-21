# UC-141 · Recalcular riesgo manualmente

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, IES_OPERATOR
- Permisos: `students:manage`
- Precondiciones: Sesión válida y token CSRF.
- Funcionalidad: [Consulta, explicación y recálculo de riesgo](../../features/monitoring/risk-assessments.md)

## Escenarios

### Feliz

- **Given** un beneficiario `ACTIVE` de su alcance y un periodo abierto
- **When** envía el motivo
- **Then** recibe 200 con los niveles y queda auditado

### Estado no seguido

- **Given** un beneficiario `WITHDRAWN`
- **When** solicita recalcular
- **Then** 409 `Risk is not recalculated for this beneficiary status.`

### Periodo cerrado

- **Given** un periodo no abierto para la IES
- **When** solicita recalcular
- **Then** 409 `Risk can only be recalculated for an open period.`

### Fuera de alcance

- **Given** un beneficiario de otra IES
- **When** un operador solicita recalcular
- **Then** 404

## Endpoints

- [`POST /api/v1/beneficiaries/{beneficiaryId}/risk-assessments/{periodId}/recalculate`](../../features/monitoring/risk-assessments.md#post-recalculate)
