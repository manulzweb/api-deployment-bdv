# UC-064 Consultar una ficha

Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- **ID:** UC-064
- **Actores:** Administrador, Supervisor, Operador IES, Estudiante
- **Permisos:** `tracking-record:create | tracking-record:review | reports:view`
- **Precondiciones:** La ficha existe y está en el alcance.
- **Endpoint(s):** `GET /api/v1/tracking-records/{id}`, `GET /api/v1/beneficiaries/{beneficiaryId}/tracking-records/{periodId}`
- **Funcionalidad:** [record-query](../../features/academic-tracking/record-query.md)

## Escenarios

### Consulta

- **Given** ficha propia del alcance
- **When** la solicita por id o por beneficiario y periodo
- **Then** 200 con modelo, notas e inglés

### Sin ficha

- **Given** beneficiario sin ficha en el periodo
- **When** consulta por periodo
- **Then** 404 sin crearla

### Fuera de alcance

- **Given** ficha de otra IES
- **When** consulta
- **Then** 404
