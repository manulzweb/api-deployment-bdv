# UC-004 — Consultar usuario actual

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Usuario autenticado
- Permisos: Cualquier autenticado
- Precondiciones: JWT vigente.
- Endpoint: `GET /api/v1/auth/me`
- Funcionalidad: [access-control](../../features/identity-access/access-control.md)

## Escenarios

### Consulta

- **Dado** un JWT válido
- **Cuando** pide `me`
- **Entonces** recibe rol, alcance y permisos leídos de la base de datos

### Sin token

- **Dado** un cliente sin JWT
- **Cuando** pide `me`
- **Entonces** recibe 401
