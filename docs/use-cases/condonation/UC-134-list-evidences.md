# UC-134 — Listar evidencias

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- Permisos: evidence:upload o plan:approve
- Precondiciones: Beneficiario en alcance
- Endpoint(s): `GET /api/v1/beneficiaries/{beneficiaryId}/evidences`
- Funcionalidad: [Consulta y descarga de evidencias](../../features/condonation/evidence-access.md)

## Escenarios

**Feliz**

- Given evidencias de dos periodos
- When se filtra por periodo
- Then solo las de ese periodo

**Ajeno**

- Given operador de otra IES
- When lista
- Then 404
