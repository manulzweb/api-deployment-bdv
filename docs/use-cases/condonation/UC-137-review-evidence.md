# UC-137 — Revisar una evidencia

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR
- Permisos: plan:approve
- Precondiciones: Evidencia PENDING
- Endpoint(s): `PATCH /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/review`
- Funcionalidad: [Revisión de evidencias](../../features/condonation/evidence-review.md)

## Escenarios

**Feliz**

- Given una evidencia pendiente
- When se acepta
- Then ACCEPTED y auditada

**Sin motivo**

- Given una pendiente
- When se rechaza sin comentario
- Then 400

**Ya revisada**

- Given una evidencia ACCEPTED
- When se revisa otra vez
- Then 404
