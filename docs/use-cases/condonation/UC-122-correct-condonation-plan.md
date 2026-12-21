# UC-122 — Corregir un plan

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: IES_OPERATOR, STUDENT
- Permisos: plan:edit o plan:activities:record
- Precondiciones: Plan DRAFT o REJECTED en alcance
- Endpoint(s): `PATCH /api/v1/condonation-plans/{id}`
- Funcionalidad: [Propuesta y consulta de planes de condonación](../../features/condonation/plan-proposal.md)

## Escenarios

**Feliz**

- Given un plan REJECTED
- When el operador cambia la fecha final
- Then recibe 200

**Bloqueado**

- Given un plan IN_REVIEW
- When se intenta corregir
- Then recibe 409

**Estudiante en rechazado**

- Given un plan REJECTED
- When el estudiante lo corrige
- Then recibe 403
