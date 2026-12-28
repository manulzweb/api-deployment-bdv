# Cómo contribuir

Las reglas de arquitectura y código están en [specs/](../specs/constitution.md). Aquí está el flujo de trabajo.

## Ramas

- `develop`: integración. Todos los PR van aquí.
- `main`: producción. Solo recibe PR desde `develop`, `release/x.y.z` o `hotfix/…`.
- Las ramas de trabajo salen de `develop`, en minúsculas y con guiones: `feature/hu-21-gestion-usuarios`, `fix/…`, `refactor/…`, `docs/…`, `test/…`, `chore/…`, `ci/…`.

## Commits

En inglés, con [Conventional Commits](https://www.conventionalcommits.org) y un scope en kebab-case, o con el prefijo `[US-123]`:

```text
feat(users): add the user list endpoint
[US-24] fix: reject expired reset links
```

El título del PR sigue el mismo formato. El CI valida ambos.

## Antes de subir

Desde `app/`:

```sh
npm run typecheck
npm run check:structure
npm run format:check
npm run lint
npm run lint:eslint
npm run spellcheck
npm run knip
npm test
npm run test:e2e
npm run build
```

Con Docker disponible, también `npm run test:integration`. Si cambian rutas o esquemas, regenera el contrato con `npm run openapi:generate` (después del build) y revísalo con `npm run openapi:lint`.

## Pull requests

1. Completa la plantilla; el CI exige una descripción.
2. Espera a que todos los checks estén en verde antes de fusionar.
3. Si cambia el contrato de la API, avisa al frontend.

## Publicar una versión

Usamos [versionado semántico](https://semver.org/lang/es/): `vMAYOR.MENOR.PARCHE`. El número se elige a mano según lo que cambió desde la versión anterior:

| Parte  | Cuándo sube                       | Ejemplo           |
| ------ | --------------------------------- | ----------------- |
| MAYOR  | Cambio incompatible con la API    | `1.4.2` → `2.0.0` |
| MENOR  | Funcionalidad nueva y compatible  | `1.4.2` → `1.5.0` |
| PARCHE | Corrección de errores, compatible | `1.4.2` → `1.4.3` |

La versión vive en `app/package.json`, de donde la lee Swagger, y debe coincidir con la etiqueta de Git.

1. En una rama `release/x.y.z`, sube la versión y regenera el contrato. Desde `app/`:

   ```sh
   npm version x.y.z --no-git-tag-version
   npm run build && npm run openapi:generate
   ```

2. Junta el changelog (ver `docs/changelog/README.md`).
3. Lleva la rama a `develop`, abre un PR de `develop` a `main` y fusiónalo con el CI en verde.
4. Crea la etiqueta sobre `main` y súbela:

   ```sh
   git fetch origin
   git tag -a vx.y.z origin/main -m "vx.y.z"
   git push origin vx.y.z
   ```

5. El workflow `Release` comprueba que la etiqueta está en `main` y coincide con `app/package.json`, y crea el Release con sus notas.

Con un sufijo (`1.1.0-beta.1`, `1.1.0-rc.1`) se publica como pre-release. Una versión publicada no se reemplaza: si algo falla, se publica la siguiente.
