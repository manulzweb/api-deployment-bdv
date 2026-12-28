# chore/deploy-external-db

- Guía nueva de despliegue paso a paso, enlazada desde el README.
- `deploy/install.sh` instala y `deploy/update.sh` actualiza la pila de producción con Docker Compose.
- Copias separadas: `backup-db.sh` y `backup-volumes.sh`; `restore.sh` recibe las dos carpetas.
- Producción admite un PostgreSQL propio por URL (`deploy/docker-compose.yml`).
