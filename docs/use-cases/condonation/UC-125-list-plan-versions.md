# UC-125 — Consultar versiones de un plan

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: plan:edit o plan:approve
- Precondiciones: Plan en alcance
- Endpoint(s): `GET /api/v1/condonation-plans/{id}/versions`
- Funcionalidad: [Propuesta y consulta de planes de condonación](../../features/condonation/plan-proposal.md)

## Escenarios

**Feliz**

- Given un plan reenviado
- When se listan versiones
- Then aparecen de la más reciente a la más antigua

**Sin permiso**

- Given un estudiante
- When las consulta
- Then recibe 403
