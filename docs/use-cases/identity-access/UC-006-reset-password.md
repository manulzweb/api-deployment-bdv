# UC-006 — Restablecer o definir contraseña

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Titular (anónimo)
- Permisos: Público
- Precondiciones: Token vigente.
- Endpoint: `POST /api/v1/auth/reset-password`
- Funcionalidad: [password-recovery](../../features/identity-access/password-recovery.md)

## Escenarios

### Cambio

- **Dado** un token sin usar
- **Cuando** envía una contraseña que cumple la política
- **Entonces** recibe 200 y se registra en la bitácora

### Token usado o vencido

- **Dado** un token consumido
- **Cuando** lo reutiliza
- **Entonces** recibe 400

### Contraseña débil

- **Dado** un token vigente
- **Cuando** envía una contraseña sin símbolo
- **Entonces** recibe 400
