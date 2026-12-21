# UC-007 — Crear usuario

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Administrador
- Permisos: `users:manage`
- Precondiciones: Admin autenticado y token CSRF.
- Endpoint: `POST /api/v1/users`
- Funcionalidad: [user-management](../../features/identity-access/user-management.md)

## Escenarios

### Alta

- **Dado** un correo libre y datos coherentes
- **Cuando** crea la cuenta
- **Entonces** recibe 201 y se envía la invitación

### Correo repetido

- **Dado** un correo ya usado
- **Cuando** crea la cuenta
- **Entonces** recibe 409

### Operador sin IES

- **Dado** rol `IES_OPERATOR` sin `iesId`
- **Cuando** crea la cuenta
- **Entonces** recibe 400

### Sin permiso

- **Dado** un supervisor
- **Cuando** intenta crear
- **Entonces** recibe 403
