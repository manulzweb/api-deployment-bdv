# UC-002 — Obtener token de acceso

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Usuario con sesión
- Permisos: Público (exige cookie)
- Precondiciones: Sesión abierta.
- Endpoint: `POST /api/v1/auth/refresh`
- Funcionalidad: [session-authentication](../../features/identity-access/session-authentication.md)

## Escenarios

### Emisión

- **Dado** una sesión vigente
- **Cuando** pide un token
- **Entonces** recibe un JWT de 10 minutos

### Sin sesión

- **Dado** un cliente sin cookie
- **Cuando** pide un token
- **Entonces** recibe 401
