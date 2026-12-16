# Especificación de recuperación de contraseña (HU-24)

## Requisitos

- `POST /auth/forgot-password` envía un enlace de recuperación al correo.
- La respuesta es la misma exista o no el correo.
- El enlace caduca a los 15 minutos y es de un solo uso.
- `POST /auth/reset-password` cambia la contraseña con el token.
- La nueva contraseña tiene al menos 8 caracteres, mayúscula, minúscula, número y carácter especial.
- El restablecimiento queda en la bitácora (`entity: 'User'`, motivo `Password reset`).
- Las dos rutas son públicas y tienen límite de peticiones: 3 por minuto en `forgot-password` y 5 en `reset-password`.
- Se apoya en la instancia de Better Auth de HU-23: no hay un segundo sistema de tokens.
- El enlace apunta a `FRONTEND_URL/reset-password`; nunca se construye con la cabecera `Origin`.
- Los registros nunca incluyen el correo, el enlace ni el token.
- Sin `SMTP_HOST` fuera de producción el correo se genera sin enviarse; en producción es obligatorio.
- El correo está en inglés e incluye el logo institucional.

## Criterios de aceptación

- Correo registrado o no: misma respuesta `200`.
- Token válido: la contraseña cambia y el usuario inicia sesión con ella.
- Token usado, vencido o falso: `400`.
- Contraseña débil: `400`.
- El restablecimiento aparece en la bitácora.
