# API

El contrato es [`openapi.json`](openapi.json), generado desde el código. Todo cuelga de `/api/v1`, salvo `/health` y `/health/ready`.

En desarrollo se consulta en `http://localhost:3000/api/docs`.

## Regenerar el contrato

Desde `app/`:

```sh
npm run build && npm run openapi:generate
npm run openapi:lint
```

La CI falla si el archivo versionado no coincide con el generado. Las reglas de rutas, verbos y códigos están en [`ai/instructions/AGENTS.md`](../../ai/instructions/AGENTS.md#5-endpoints-rest-nivel-2).
