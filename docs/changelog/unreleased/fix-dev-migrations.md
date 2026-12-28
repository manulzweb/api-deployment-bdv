# fix/dev-migrations

- En desarrollo, `docker compose up` reconstruye las imágenes de `api`, `worker` y `tenant-migrator`: las migraciones van dentro de la imagen y tras un `git pull` se usaban las anteriores.
- Con `--watch`, un cambio en `app/prisma/` reconstruye esos servicios.
- `worker` ya no compila por su cuenta en desarrollo: ejecuta el `dist/` que compila `api`, y gasta menos memoria.
