# Changelog — 16/12/2026

- CORS en desarrollo: fuera de producción, la API y Better Auth aceptan `http://localhost` y `http://127.0.0.1` en cualquier puerto, sin listarlos en `TRUSTED_ORIGINS`. En producción solo valen los orígenes de `TRUSTED_ORIGINS`.
- El puerto de la API pasa a ser `3000` (antes `3002`): `.env.example`, `Dockerfile`, CI, pruebas y documentación.
