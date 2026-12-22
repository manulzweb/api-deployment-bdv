# UC-128 — Registrar una actividad ejecutada

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: IES_OPERATOR, STUDENT
- Permisos: plan:activities:record
- Precondiciones: Plan APPROVED o IN_PROGRESS
- Endpoint(s): `POST /api/v1/condonation-plans/{id}/activities`
- Funcionalidad: [Ejecución, informe y evaluación del plan](../../features/condonation/plan-execution-and-evaluation.md)

## Escenarios

**Feliz**

- Given un plan APPROVED
- When el estudiante registra horas
- Then 201 y el plan pasa a IN_PROGRESS

**Plan en borrador**

- Given un plan DRAFT
- When se registra
- Then 409

**Actividad ajena**

- Given una actividad de otro plan
- When se registra
- Then 404
