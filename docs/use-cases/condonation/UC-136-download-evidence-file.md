# UC-136 — Descargar el archivo

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT
- Permisos: evidence:upload o plan:approve
- Precondiciones: Evidencia en alcance
- Endpoint(s): `GET /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/file`
- Funcionalidad: [Consulta y descarga de evidencias](../../features/condonation/evidence-access.md)

## Escenarios

**Feliz**

- Given un archivo íntegro
- When se descarga
- Then adjunto y auditoría

**Alterado**

- Given el archivo cambió en disco
- When se descarga
- Then 500 sin entregar contenido
