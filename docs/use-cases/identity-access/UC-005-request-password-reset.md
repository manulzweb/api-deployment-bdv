# UC-005 — Solicitar recuperación de contraseña

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: Titular (anónimo)
- Permisos: Público
- Precondiciones: SMTP configurado.
- Endpoint: `POST /api/v1/auth/forgot-password`
- Funcionalidad: [password-recovery](../../features/identity-access/password-recovery.md)

## Escenarios

### Correo registrado

- **Dado** una cuenta existente
- **Cuando** pide recuperación
- **Entonces** recibe la respuesta genérica y un correo (hoy su enlace responde 403, F-IAM-001)

### Correo desconocido

- **Dado** un correo sin cuenta
- **Cuando** pide recuperación
- **Entonces** recibe la misma respuesta y no se envía nada

### Exceso

- **Dado** tres solicitudes en un minuto
- **Cuando** envía la cuarta
- **Entonces** recibe 429
