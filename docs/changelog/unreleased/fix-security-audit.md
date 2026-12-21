# Seguridad de la plataforma

Corrige los hallazgos de la auditoría del 21/12/2026. Detalle en `specs/features/platform-security/`.

- Login protegido contra fuerza bruta por cuenta y por IP, en sus dos rutas; solo JSON.
- Restablecer la contraseña cierra las sesiones; `update-user` deshabilitado.
- 120 peticiones por minuto y usuario.
- Entorno validado al arrancar; producción rechaza los secretos de ejemplo.
- La API usa un rol de base de datos sin DDL y su puerto queda en `127.0.0.1`.
- Nuevo `GET /health/ready`.
- Consultas de auditoría y del tablero movidas a sus DAO.
- Redis en dos instancias (caché y seguridad), sin puerto publicado y con ACL: límites compartidos
  entre instancias y cachés de sesión, tablero, catálogo y modelos de calificación. Sin Redis, la API
  sigue con PostgreSQL.
- `Idempotency-Key` opcional en la importación de beneficiarios.
- Al actualizar un entorno local: `docker compose up -d --build --remove-orphans` (el servicio `redis`
  se sustituye por dos) y copiar de `.env.example` las variables de Redis que se quieran cambiar.
