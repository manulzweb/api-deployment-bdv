# UC-127 — Aprobar o rechazar un plan

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR
- Permisos: plan:approve
- Precondiciones: Plan IN_REVIEW
- Endpoint(s): `POST /api/v1/condonation-plans/{id}/review`
- Funcionalidad: [Envío y revisión de planes](../../features/condonation/plan-review.md)

## Escenarios

**Aprobación**

- Given un plan en revisión
- When el supervisor aprueba
- Then pasa a APPROVED

**Rechazo sin motivo**

- Given un plan en revisión
- When se rechaza sin observaciones
- Then recibe 400

**Sin permiso**

- Given un operador
- When intenta revisar
- Then recibe 403
