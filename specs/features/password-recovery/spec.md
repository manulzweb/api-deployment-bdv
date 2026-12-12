# Especificación de recuperación de contraseña (HU-24)

## Requisitos

- `POST /auth/forgot-password` envía un enlace de recuperación al correo.
- La respuesta es la misma exista o no el correo.
- El enlace caduca a los 15 minutos y es de un solo uso.
- `POST /auth/reset-password` cambia la contraseña con el token.
- La nueva contraseña tiene al menos 8 caracteres, mayúscula, minúscula, número y carácter especial.
- El restablecimiento queda en la bitácora (`entity: 'User'`, motivo `Password reset`).
- Las dos rutas son públicas y tienen límite de peticiones.
- El correo está en inglés e incluye el logo institucional.

## Criterios de aceptación

- Correo registrado o no: misma respuesta `200`.
- Token válido: la contraseña cambia y el usuario inicia sesión con ella.
- Token usado, vencido o falso: `400`.
- Contraseña débil: `400`.
- El restablecimiento aparece en la bitácora.
