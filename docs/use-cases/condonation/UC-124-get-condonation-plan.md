# UC-124 — Consultar un plan

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- Permisos: plan:edit o plan:approve o plan:activities:record
- Precondiciones: Plan en alcance
- Endpoint(s): `GET /api/v1/condonation-plans/{id}`
- Funcionalidad: [Propuesta y consulta de planes de condonación](../../features/condonation/plan-proposal.md)

## Escenarios

**Feliz**

- Given un plan propio
- When el estudiante lo consulta
- Then ve actividades, avance y conteo de evidencias

**Ajeno**

- Given un plan de otro estudiante
- When lo consulta
- Then recibe 404
