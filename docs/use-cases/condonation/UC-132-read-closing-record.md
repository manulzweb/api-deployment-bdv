# UC-132 — Consultar la constancia de cierre

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- Permisos: reports:view
- Precondiciones: Plan en alcance
- Endpoint(s): `GET /api/v1/condonation-plans/{id}/closure`
- Funcionalidad: [Cierre de condonación](../../features/condonation/plan-closure.md)

## Escenarios

**Feliz**

- Given un plan que cerró la condonación
- When se consulta
- Then 200 con la constancia

**Sin cierre**

- Given otro plan
- When se consulta
- Then 404
