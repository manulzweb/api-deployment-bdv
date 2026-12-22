# UC-010 — Actualizar usuario

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Administrador
- Permisos: `users:manage`
- Precondiciones: Admin autenticado, token CSRF y motivo.
- Endpoint: `PATCH /api/v1/users/{id}`
- Funcionalidad: [user-management](../../features/identity-access/user-management.md)

## Escenarios

### Cambio de rol

- **Dado** otra cuenta no estudiantil
- **Cuando** cambia el rol con motivo
- **Entonces** recibe 200

### Sobre sí mismo

- **Dado** su propia cuenta
- **Cuando** cambia su rol
- **Entonces** recibe 409

### Sin motivo

- **Dado** cualquier cambio
- **Cuando** omite `reason`
- **Entonces** recibe 400

### Estudiante

- **Dado** una cuenta `STUDENT`
- **Cuando** la edita
- **Entonces** recibe 409
