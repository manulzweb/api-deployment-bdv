# chore/dev-compose

- El Compose de desarrollo pasa a `docker-compose.dev.yml`. Con un `.env` ya creado hay que añadir `COMPOSE_FILE=docker-compose.dev.yml`.
- En desarrollo, los dos Redis se publican en `127.0.0.1` (puertos `6379` y `6380`, configurables).
- En desarrollo se puede depurar `api` (puerto `9229`) y `worker` (`9230`) desde el editor.
- Mailpit captura los correos de desarrollo (http://localhost:8025). La aplicación acepta SMTP sin TLS solo hacia un servidor local y fuera de producción.
