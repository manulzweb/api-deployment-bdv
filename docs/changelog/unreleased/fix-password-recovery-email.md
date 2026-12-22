# fix/password-recovery-email

- El correo de recuperación se envía en segundo plano: `POST /auth/forgot-password` ya no espera al SMTP y responde igual de rápido exista o no la cuenta (cierra el oráculo de tiempo ID-008). Un fallo de envío se sigue registrando sin email, enlace ni token, y no se propaga.
- El transporte SMTP usa el pool de nodemailer (`pool: true`, 2 conexiones, 100 mensajes por conexión) para reutilizar la sesión autenticada y no superar el límite de inicios de sesión de Gmail (`EAUTH 454 Too many login attempts`).
- Los enlaces de los correos (recuperación e invitación de cuenta) ya no se codifican dos veces: `encodeURI` convertía `callbackURL=http%3A…` en `http%253A…` y el backend respondía `403 INVALID_CALLBACK_URL`. El texto lleva la URL tal cual y el `href` solo escapa caracteres HTML.
- Pruebas unitarias nuevas del servicio de correo y del notificador.
