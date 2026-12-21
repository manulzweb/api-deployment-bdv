# UC-133 — Subir una evidencia

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, IES_OPERATOR, STUDENT
- Permisos: evidence:upload
- Precondiciones: Beneficiario en alcance
- Endpoint(s): `POST /api/v1/beneficiaries/{beneficiaryId}/evidences`
- Funcionalidad: [Subida de evidencias](../../features/condonation/evidence-upload.md)

## Escenarios

**Feliz**

- Given un PDF válido
- When se sube
- Then 201 en PENDING

**Contenido activo**

- Given un PDF con JavaScript visible
- When se sube
- Then 400

**Ajeno**

- Given otro beneficiario
- When un estudiante sube
- Then 404

**Plan bloqueado**

- Given un plan IN_REVIEW
- When se sube ligada a él
- Then 409
