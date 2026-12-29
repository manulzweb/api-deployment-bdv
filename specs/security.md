# Especificación de seguridad de Beca de tu Vida

## 1. Autenticación

- Correo y contraseña con better-auth. Las contraseñas se guardan cifradas y nunca se devuelven.
- El login crea una sesión (cookie). `POST /auth/refresh` emite un JWT EdDSA de 10 minutos.
- El JWT solo lleva `sub` (usuario) y `sid` (sesión): no lleva el rol.
- En cada petición se comprueba, en orden:
  1. Firma Ed25519 con la llave publicada en `/api/auth/jwks` (se rechazan `alg: none`, HS256 y otras llaves).
  2. Vigencia, emisor (`iss`) y audiencia (`aud`).
  3. Que la sesión exista, sea del usuario y no haya vencido.
  4. Que el usuario exista y tenga un rol conocido.
- Tras un logout, el JWT deja de servir aunque no haya vencido.

## 2. Autorización

Roles:

- `ADMIN`: equipo de la Secretaría con control total.
- `SUPERVISOR`: Secretaría; aprueba planes, ve reportes y exporta.
- `IES_OPERATOR`: funcionario de una IES; solo ve su IES.
- `STUDENT`: becario; solo ve su información.

Mecanismos:

- `@RequirePermission(Permission.X)`: el rol debe tener el permiso (`403` si no).
- `@Can.Anyone()`: cualquier usuario autenticado.
- `@Public()`: sin autenticación; debe declararse explícitamente.
- Una ruta sin declaración responde `403` (denegado por defecto).
- `ScopeService`: un registro fuera del alcance responde `404`; los listados se filtran con `filterFor`.
- El esquema de Postgres de una IES sale de la base, nunca de la petición (`docs/architecture/adr/ADR-004-one-schema-per-ies.md`, punto 2).

La matriz rol → permisos está en `src/common/enums/index.ts` y sigue la sección 11 del diseño funcional.

- `self-report:configure` (HU-14): solo `ADMIN`. Configura el cuestionario de autorreportes (banco y versiones); no se extiende a operadores ni supervisores sin aprobación.
- Las respuestas individuales de los autorreportes solo las ven el `ADMIN` y el estudiante que respondió; la exportación `DETAILED` es solo del `ADMIN` (403 para los demás).
- La escala de puntuación (puntaje de cada opción, preguntas que puntúan y bandas) solo la ve el `ADMIN`: el estudiante recibe sus preguntas y respuestas sin puntajes, también en el detalle de su autorreporte.
- Bienestar y proyecto de vida (HU-12): `wellbeing:record` solo lo tiene el `IES_OPERATOR` y `wellbeing:view` el `IES_OPERATOR` y el `ADMIN`. `reports:view` no da acceso, porque también lo tiene el estudiante. El `SUPERVISOR` ve el nivel y el puntaje de riesgo por dimensión (incluido bienestar) y las alertas, pero el backend no le devuelve valores de indicadores de bienestar ni de proyecto de vida (`risk-explanations`) ni las observaciones y recomendaciones del seguimiento (decisión D-4). Las observaciones no van a la bitácora, al evento de riesgo ni a los logs del módulo, y los errores de validación no repiten el texto rechazado: la bitácora solo registra si existen o cambiaron. El motivo de una corrección es un código, no texto libre.

- Para el rol estudiante, el identificador del beneficiario y la institución deben coincidir. Solo el administrador puede consultar las reglas y los datos de origen del cálculo de riesgo.
- La reversión de pérdida del beneficio requiere `benefit:reverse` y vuelve a suspensión. El supervisor no puede ejecutar las otras transiciones.

## 3. Registro de usuarios

- No hay registro público (`disableSignUp`).
- `role`, `iesId` y `studentId` son campos `input: false`: ninguna ruta pública los escribe.
- En desarrollo, los usuarios los crea el seed (`seeders.md`), que se niega a correr en producción porque todos comparten una contraseña.
- En producción los crea un `ADMIN` con `/users` (HU-21). Ningún script crea el primer `ADMIN` (AUTH-T017).

## 4. Recuperación de contraseña

- El enlace caduca a los 15 minutos y es de un solo uso.
- La respuesta no revela si el correo está registrado.
- El restablecimiento queda en la bitácora.
- Las rutas tienen un límite de peticiones propio.

## 5. Protección HTTP

- Helmet, CORS con `TRUSTED_ORIGINS` (fuera de producción también `http://localhost` y `http://127.0.0.1` en cualquier puerto, para CORS y para Better Auth), cookies firmadas y CSRF de doble envío con `csrf-csrf` (excepto las rutas de sesión `/api/v1/auth/*` y las de better-auth `/api/auth/*`): el token se pide en `GET /api/v1/csrf-token`, se envía en la cabecera `X-CSRF-Token` y queda ligado a un identificador del navegador en una cookie firmada.
- Fechas sin hora se leen en la zona del programa (`America/Bogota`, -05:00): el inicio de un periodo es el comienzo del día; fin, plazo de notas y prórrogas, el final del día.
- `ThrottlerGuard` global: 100 peticiones por segundo por ruta e instancia. La cuota se asigna al usuario autenticado o a la IP resuelta por Express en rutas públicas. Recuperación conserva sus límites específicos y salud queda exenta. Configurar `TRUST_PROXY_HOPS` con el número de proxies de confianza únicamente si no hay acceso directo a la API.

## 6. Validación de entrada

- Toda entrada pasa por un esquema Zod; los campos desconocidos se rechazan.
- El cliente no puede fijar campos protegidos (rol, estado calculado, identificadores del sistema).

## 7. Bitácora

- Toda acción sensible (crear, editar, cambiar estado, reabrir periodo) queda registrada con usuario, rol, IES, motivo, IP y cambio.
- Las exportaciones quedan registradas como `REPORT_EXPORT` con filtros y número de filas, nunca con las filas (autorreportes, HU-14).
- Los valores sensibles se sanean antes de guardarse.
- La tabla `audit_logs` es de solo inserción.

## 8. Errores

- Los errores de autenticación no indican si existe la cuenta.
- Los errores internos y los secretos no se exponen.

## 9. Variables de entorno

- Los secretos no se versionan.
- La aplicación valida al arrancar las variables obligatorias (`BETTER_AUTH_SECRET` de 32 caracteres o más, `DATABASE_URL`, `BETTER_AUTH_URL` en producción).
