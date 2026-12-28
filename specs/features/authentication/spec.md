# Especificación de autenticación y autorización

## Requisitos

- Los usuarios inician sesión con correo y contraseña (`POST /auth/login`).
- La sesión se guarda en la base de datos; `POST /auth/refresh` emite un JWT EdDSA de 10 minutos.
- El JWT solo lleva `sub` y `sid`; el rol se lee de la base de datos en cada petición.
- `POST /auth/logout` revoca la sesión y el JWT deja de servir.
- Cada usuario ve sus sesiones abiertas (`GET /auth/sessions`), cierra una (`POST /auth/sessions/:id/revoke`) o todas las demás (`POST /auth/logout-others`). La respuesta nunca incluye el token.
- Captcha (desactivado por ahora en el código): con `CAPTCHA_SECRET_KEY`, el login y la recuperación de contraseña exigen un captcha resuelto, también en `/api/auth/*`. Las invitaciones que envía el servidor no lo necesitan.
- `GET /auth/me` devuelve rol, alcance y permisos.
- Roles: `ADMIN`, `SUPERVISOR`, `IES_OPERATOR`, `STUDENT`.
- Decoradores: `@RequirePermission()`, `@Can.Anyone()`, `@Public()` y `@CurrentUser()`.
- `ScopeService` limita los registros a la IES del operador o al propio estudiante.
- No hay registro público ni forma de cambiar el propio rol.
- Solo `ADMIN` (permiso `users:manage`) crea y edita cuentas con `/users`, y las desactiva o reactiva con `PATCH /users/:id/status` (HU-21).
- Un usuario `INACTIVE` no accede aunque conserve un JWT vigente (`401`).
- Un usuario `INACTIVE` no inicia sesión ni por `/auth/login` ni por `/api/auth/*` (`401`, código `ACCOUNT_INACTIVE`): un hook `databaseHooks.session.create.before` rechaza cualquier sesión nueva. Al desactivarlo se borran sus sesiones abiertas.

## Criterios de aceptación

- Credenciales correctas devuelven la cookie de sesión; incorrectas, `401`.
- JWT ausente, falsificado, `alg: none`, HS256 o vencido: `401`.
- Sesión cerrada con JWT aún vigente: `401`.
- Cerrar la sesión de otra persona: `404`, y sigue abierta.
- Captcha encendido: sin respuesta, `400`; rechazado, `403`; proveedor caído, `503`. En ningún caso se abre sesión.
- Rol desconocido en la base de datos: `401`.
- Rol sin permiso: `403`. Ruta sin declaración: `403`.
- Registro de otra IES: `404`.
- Un cambio de rol en la base de datos aplica en la siguiente petición.
- `POST /api/auth/update-user` no permite cambiar `role` ni `iesId`.
- Rol sin `users:manage` en `/users`: `403`.
- Un `IES_OPERATOR` sin IES, o un rol de Secretaría con IES: `400`. Correo repetido: `409`.
- Nadie cambia su propio rol ni se desactiva; el último `ADMIN` activo no pierde acceso: `409`, también con peticiones simultáneas.
- Reactivar una cuenta cuya IES no existe o está inactiva: `400`.
- Usuario desactivado con JWT vigente: `401`; al reactivarlo vuelve a entrar.
- El alta no recibe ni devuelve contraseñas: el usuario la define con el enlace enviado a su correo, de un solo uso y válido 48 horas (`INVITATION_LINK_TTL_HOURS`). El enlace de recuperación sigue durando 15 minutos.
