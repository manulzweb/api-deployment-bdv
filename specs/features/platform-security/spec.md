# Seguridad de la plataforma

Estado: en implementación en `fix/security-audit`. Origen: auditoría del 21/12/2026. El plan aprobado
está en [`plan.md`](plan.md) y el avance, con sus desviaciones, en [`tasks.md`](tasks.md).

## Login

- 3 fallos por correo (sin mayúsculas ni espacios) cada 5 minutos: `429` con `Retry-After`. Un ingreso
  correcto borra esos fallos.
- Desde 30 fallos por IP en 5 minutos, cada intento de esa IP espera más (hasta 5 s); no se bloquea.
- 300 peticiones de login por IP cada 5 minutos.
- Vale igual para `/api/v1/auth/login` y `/api/auth/sign-in/email`. La primera solo acepta JSON (`415`).
- Los contadores se guardan con HMAC: ni correos ni IP en claro.

## Sesiones, límites y configuración

- Restablecer la contraseña cierra todas las sesiones. Desactivar un usuario también.
- `/api/auth/update-user` está deshabilitado: las cuentas las cambia la gestión de usuarios.
- La IP del cliente es `req.ip` según `TRUST_PROXY_HOPS`; `X-Forwarded-For` enviado por el cliente no cuenta.
- 120 peticiones por minuto y usuario; sin sesión, 100 por segundo e IP.
- El entorno se valida al arrancar. En producción se rechazan los valores publicados en `.env.example`.
- La API corre con un rol sin DDL (`DB_APP_USER`); las migraciones, con el dueño.
- `/health` indica que la API vive; `/health/ready`, que además responde PostgreSQL.
