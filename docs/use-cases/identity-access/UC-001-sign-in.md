# UC-001 — Iniciar sesión

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Cualquier cuenta
- Permisos: Público
- Precondiciones: Cuenta `ACTIVE` con contraseña.
- Endpoint: `POST /api/v1/auth/login`
- Funcionalidad: [session-authentication](../../features/identity-access/session-authentication.md)

## Escenarios

### Inicio correcto

- **Dado** una cuenta activa
- **Cuando** envía correo y contraseña válidos
- **Entonces** recibe 200 y la cookie de sesión

### Credenciales erróneas

- **Dado** una cuenta existente
- **Cuando** envía otra contraseña
- **Entonces** recibe 401

### Cuenta inactiva

- **Dado** una cuenta `INACTIVE`
- **Cuando** envía sus credenciales correctas
- **Entonces** recibe 401 `ACCOUNT_INACTIVE`

### Cuerpo inválido

- **Dado** cualquier cliente
- **Cuando** envía un correo mal formado
- **Entonces** recibe 400
