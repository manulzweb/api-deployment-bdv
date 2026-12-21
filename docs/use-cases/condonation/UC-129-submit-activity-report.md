# UC-129 — Presentar el informe de actividades

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: IES_OPERATOR
- Permisos: plan:edit
- Precondiciones: Plan IN_PROGRESS
- Endpoint(s): `POST /api/v1/condonation-plans/{id}/submit-report`
- Funcionalidad: [Ejecución, informe y evaluación del plan](../../features/condonation/plan-execution-and-evaluation.md)

## Escenarios

**Feliz**

- Given un plan en ejecución
- When el operador presenta el informe
- Then REPORT_SUBMITTED

**Sin ejecuciones**

- Given un plan APPROVED
- When se presenta
- Then 409
