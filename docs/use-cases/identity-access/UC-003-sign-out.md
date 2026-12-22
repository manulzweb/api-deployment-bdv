# UC-003 — Cerrar sesión

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Usuario con sesión
- Permisos: Público
- Precondiciones: Ninguna.
- Endpoint: `POST /api/v1/auth/logout`
- Funcionalidad: [session-authentication](../../features/identity-access/session-authentication.md)

## Escenarios

### Cierre

- **Dado** una sesión abierta y un JWT emitido
- **Cuando** cierra sesión
- **Entonces** recibe 204 y el JWT deja de funcionar

### Sin sesión

- **Dado** un cliente sin cookie
- **Cuando** cierra sesión
- **Entonces** recibe 204
