# chore/layout-deploy

- Los Compose pasan a `deploy/compose/` y los scripts a `deploy/scripts/{lifecycle,backup,recovery}/`.
- Hay que actualizar `COMPOSE_FILE` en `.env` (desarrollo y producción) y la ruta de `cron`.
