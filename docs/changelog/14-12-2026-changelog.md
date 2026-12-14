# Changelog — 14/12/2026

- `GET /health` respondía 404: ahora responde `200` con `{ "status": "ok" }`, sin autenticación y sin consultar la base de datos. Swagger declara la etiqueta `Health` y `docs/openapi.json` incluye la ruta.
