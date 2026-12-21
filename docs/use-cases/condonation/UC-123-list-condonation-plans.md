# UC-123 — Listar planes

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- Permisos: plan:edit o plan:approve o plan:activities:record
- Precondiciones: Sesión válida
- Endpoint(s): `GET /api/v1/condonation-plans`
- Funcionalidad: [Propuesta y consulta de planes de condonación](../../features/condonation/plan-proposal.md)

## Escenarios

**Feliz**

- Given planes de varias IES
- When un operador lista
- Then solo ve los de su IES

**Filtro ajeno**

- Given un estudiante
- When filtra por otro beneficiario
- Then recibe lista vacía
