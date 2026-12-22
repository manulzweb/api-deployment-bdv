# UC-009 — Consultar usuario

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Administrador
- Permisos: `users:manage`
- Precondiciones: Admin autenticado.
- Endpoint: `GET /api/v1/users/{id}`
- Funcionalidad: [user-management](../../features/identity-access/user-management.md)

## Escenarios

### Encontrado

- **Dado** un id existente
- **Cuando** lo consulta
- **Entonces** recibe 200

### Inexistente

- **Dado** un id desconocido
- **Cuando** lo consulta
- **Entonces** recibe 404
