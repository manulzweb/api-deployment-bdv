# Autenticación de la API

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

Cómo se autentica un cliente. El diseño de seguridad está en [authentication.md](../security/authentication.md) y el contrato detallado en la [funcionalidad de sesión](../features/identity-access/session-authentication.md).

1. `POST /api/v1/auth/login` con `{ "email": "<correo>", "password": "<contraseña>" }`: abre la sesión y entrega la cookie de sesión.
2. `POST /api/v1/auth/refresh` con esa cookie: devuelve un JWT EdDSA de 10 minutos.
3. Enviar `Authorization: Bearer <jwt>` en cada petición privada.
4. Para escribir (`POST`, `PATCH`) en rutas que no son de autenticación: pedir `GET /api/v1/csrf-token` y mandar `X-CSRF-Token` con sus cookies. Ver [CSRF](conventions.md#csrf).
5. `POST /api/v1/auth/logout` cierra la sesión actual. Las demás se ven y se cierran con las [sesiones propias](../features/identity-access/session-authentication.md#sesiones-propias).

Recuperación de contraseña: `POST /api/v1/auth/forgot-password` y `reset-password` (ver [la funcionalidad](../features/identity-access/password-recovery.md); el enlace por correo llega intacto y el envío no espera al servidor SMTP).

better-auth expone además rutas nativas en `/api/auth/*` (entre ellas `jwks`), que no pasan por los controles de NestJS; ver [la matriz de acceso](../security/endpoint-access-matrix.md).
