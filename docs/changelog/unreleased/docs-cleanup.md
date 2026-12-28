# docs/cleanup

- `.env.example` explica cada variable de desarrollo.
- La puesta en marcha explica cómo conectarse y probar cada servicio.
- Se borran `docs/api/` (el contrato es `openapi.json`) y `docs/audits/` (auditorías históricas). Siguen en el historial de git.
- Se borra `docs/features/`; sus 310 reglas pasan, sin volver a verificarlas, a `docs/business/business-rules.md`.
