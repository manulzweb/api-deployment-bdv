# Especificación de autenticación y autorización

## Requisitos

- Los usuarios inician sesión con correo y contraseña (`POST /auth/login`).
- La sesión se guarda en la base de datos; `POST /auth/refresh` emite un JWT EdDSA de 10 minutos.
- El JWT solo lleva `sub` y `sid`; el rol se lee de la base de datos en cada petición.
- `POST /auth/logout` revoca la sesión y el JWT deja de servir.
- `GET /auth/me` devuelve rol, alcance y permisos.
- Roles: `ADMIN`, `SUPERVISOR`, `IES_OPERATOR`, `STUDENT`.
- Decoradores: `@RequirePermission()`, `@Can.Anyone()`, `@Public()` y `@CurrentUser()`.
- `ScopeService` limita los registros a la IES del operador o al propio estudiante.
- No hay registro público ni forma de cambiar el propio rol.

## Criterios de aceptación

- Credenciales correctas devuelven la cookie de sesión; incorrectas, `401`.
- JWT ausente, falsificado, `alg: none`, HS256 o vencido: `401`.
- Sesión cerrada con JWT aún vigente: `401`.
- Rol desconocido en la base de datos: `401`.
- Rol sin permiso: `403`. Ruta sin declaración: `403`.
- Registro de otra IES: `404`.
- Un cambio de rol en la base de datos aplica en la siguiente petición.
- `POST /api/auth/update-user` no permite cambiar `role` ni `iesId`.
