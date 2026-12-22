# UC-131 — Certificar y condonar

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN
- Permisos: plan:approve y rol ADMIN
- Precondiciones: Requisitos de BR-CON-19 a BR-CON-21
- Endpoint(s): `POST /api/v1/condonation-plans/{id}/close`
- Funcionalidad: [Cierre de condonación](../../features/condonation/plan-closure.md)

## Escenarios

**Feliz**

- Given un graduado con todo cumplido
- When el ADMIN cierra
- Then sigue `GRADUATED`, su causa pasa a `CONDONATION` y recibe la constancia

**Supervisor**

- Given un supervisor
- When intenta cerrar
- Then 403

**Incompleto**

- Given una evidencia pendiente
- When se cierra
- Then 409
