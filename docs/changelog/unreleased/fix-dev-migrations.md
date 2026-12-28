# fix/dev-migrations

- En desarrollo, `docker compose up` reconstruye las imágenes de `api`, `worker` y `tenant-migrator`: las migraciones van dentro de la imagen y tras un `git pull` se usaban las anteriores.
- Con `--watch`, un cambio en `app/prisma/` reconstruye esos servicios.
- `worker` ya no compila por su cuenta en desarrollo: ejecuta el `dist/` que compila `api`, y gasta menos memoria.
- En Docker de desarrollo se compila con SWC (`app/nest-cli.docker.json`): usa mucha menos memoria y ya no falla con 768 MB. No revisa tipos; eso lo hacen `npm run typecheck`, el hook de `push` y CI.
