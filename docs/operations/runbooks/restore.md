# Restaurar

Desde `deploy/`:

1. Detener la aplicación: `docker compose stop api worker tenant-migrator`.
2. El administrador de la base carga `database.dump` en una base vacía del mismo dueño.
3. Apuntar `DATABASE_OWNER_URL` y `DATABASE_URL` de `.env` a esa base.
4. Arrancar: `docker compose up -d api worker tenant-migrator`.
5. Restaurar los archivos: `sudo ./scripts/recovery/restore.sh <carpeta bdv-files-…>`.
6. Comprobar `curl http://127.0.0.1:3000/health/ready`.
