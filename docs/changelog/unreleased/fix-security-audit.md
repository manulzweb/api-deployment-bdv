# Seguridad de la plataforma

Corrige los hallazgos de la auditoría del 21/12/2026. Detalle en `specs/features/platform-security/`.

- Login protegido contra fuerza bruta por cuenta y por IP, en sus dos rutas; solo JSON.
- Restablecer la contraseña cierra las sesiones; `update-user` deshabilitado.
- 120 peticiones por minuto y usuario.
- Entorno validado al arrancar; producción rechaza los secretos de ejemplo.
- La API usa un rol de base de datos sin DDL y su puerto queda en `127.0.0.1`.
- Nuevo `GET /health/ready`.
- Consultas de auditoría y del tablero movidas a sus DAO.
