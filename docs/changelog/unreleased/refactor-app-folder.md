# refactor/app-folder

- El proyecto Node pasa a `app/`: `package.json`, configuraciones, `Dockerfile`, `.husky/`, `src/`, `test/`, `prisma/` y `scripts/`. En la raíz quedan la infraestructura y la documentación: `docker-compose.yml`, `.env.example`, `.github/`, `docs/`, `specs/`, `ai/`, `README.md` y `sonar-project.properties`.
- Los comandos de npm se ejecutan desde `app/`. `.env` sigue en la raíz: la app, Prisma y `migrate-tenants` lo leen de `app/.env` o, si no existe, de `../.env`.
- CI (`working-directory: app`), Docker Compose (`context: ./app`), SonarQube, CODEOWNERS y los hooks de husky apuntan a la carpeta nueva. `format:check` también revisa `docs/`, `specs/`, `ai/` y `.github/`.
- `CONTRIBUTING.md` y `SECURITY.md` pasan a `.github/`. Se borra `skills-lock.json`, que bloqueaba una skill de frontend que no se usa.
