# UC-008 — Listar usuarios

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Administrador
- Permisos: `users:manage`
- Precondiciones: Admin autenticado.
- Endpoint: `GET /api/v1/users`
- Funcionalidad: [user-management](../../features/identity-access/user-management.md)

## Escenarios

### Listado

- **Dado** usuarios existentes
- **Cuando** filtra por rol o texto
- **Entonces** recibe una página ordenada por nombre

### Filtro inválido

- **Dado** un parámetro desconocido
- **Cuando** consulta
- **Entonces** recibe 400
