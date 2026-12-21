# UC-120 — Listar el catálogo de actividades

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- Permisos: plan:edit o plan:approve o plan:activities:record
- Precondiciones: Sesión válida
- Endpoint(s): `GET /api/v1/condonation-plans/activity-catalog`
- Funcionalidad: [Catálogo de actividades de condonación](../../features/condonation/activity-catalog.md)

## Escenarios

**Feliz**

- Given un usuario con permiso de planes
- When consulta el catálogo
- Then recibe 200 con las actividades activas y "Otra" al final

**Error**

- Given una petición sin sesión
- When consulta el catálogo
- Then recibe 401
