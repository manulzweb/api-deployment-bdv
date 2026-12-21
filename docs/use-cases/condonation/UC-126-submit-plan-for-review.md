# UC-126 — Enviar un plan a revisión

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: IES_OPERATOR
- Permisos: plan:edit
- Precondiciones: Plan DRAFT o REJECTED
- Endpoint(s): `POST /api/v1/condonation-plans/{id}/submit`
- Funcionalidad: [Envío y revisión de planes](../../features/condonation/plan-review.md)

## Escenarios

**Feliz**

- Given un borrador sin solapamientos
- When el operador lo envía
- Then pasa a IN_REVIEW con versión congelada

**Estado inválido**

- Given un plan APPROVED
- When se envía
- Then recibe 409
