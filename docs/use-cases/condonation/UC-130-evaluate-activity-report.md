# UC-130 — Evaluar el informe

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR
- Permisos: plan:approve
- Precondiciones: Plan REPORT_SUBMITTED
- Endpoint(s): `POST /api/v1/condonation-plans/{id}/evaluate`
- Funcionalidad: [Ejecución, informe y evaluación del plan](../../features/condonation/plan-execution-and-evaluation.md)

## Escenarios

**Feliz**

- Given un informe presentado
- When se evalúa PARTIAL
- Then estado PARTIAL y semáforo YELLOW

**Repetido**

- Given un plan ya evaluado
- When se evalúa otra vez
- Then 409
