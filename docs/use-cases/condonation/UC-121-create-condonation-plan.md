# UC-121 — Crear un plan de condonación

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: IES_OPERATOR, STUDENT
- Permisos: plan:edit o plan:activities:record
- Precondiciones: Beneficiario en alcance, periodo y catálogo válidos
- Endpoint(s): `POST /api/v1/condonation-plans`
- Funcionalidad: [Propuesta y consulta de planes de condonación](../../features/condonation/plan-proposal.md)

## Escenarios

**Feliz**

- Given un operador de la IES del beneficiario
- When envía un plan válido
- Then se crea en DRAFT con 201

**Solapamiento**

- Given un plan activo del beneficiario
- When crea otro con fechas solapadas
- Then recibe 409

**Fuera de alcance**

- Given un operador de otra IES
- When intenta crearlo
- Then recibe 404
