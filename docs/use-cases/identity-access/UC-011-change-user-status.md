# UC-011 — Activar o desactivar usuario

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Administrador
- Permisos: `users:manage`
- Precondiciones: Admin autenticado, token CSRF y motivo.
- Endpoint: `PATCH /api/v1/users/{id}/status`
- Funcionalidad: [user-management](../../features/identity-access/user-management.md)

## Escenarios

### Desactivar

- **Dado** una cuenta activa
- **Cuando** la pasa a `INACTIVE`
- **Entonces** recibe 200 y sus sesiones se cierran

### Último administrador

- **Dado** el único administrador activo
- **Cuando** se intenta desactivar
- **Entonces** recibe 409

### Estado repetido

- **Dado** una cuenta activa
- **Cuando** la activa
- **Entonces** recibe 409
