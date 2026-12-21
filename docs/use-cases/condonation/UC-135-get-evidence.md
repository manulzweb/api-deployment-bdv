# UC-135 — Consultar una evidencia

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- Permisos: evidence:upload o plan:approve
- Precondiciones: Evidencia del beneficiario
- Endpoint(s): `GET /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}`
- Funcionalidad: [Consulta y descarga de evidencias](../../features/condonation/evidence-access.md)

## Escenarios

**Feliz**

- Given una evidencia propia
- When se consulta
- Then 200 sin ruta de archivo

**De otro**

- Given una evidencia de otro estudiante
- When se consulta bajo el propio id
- Then 404
