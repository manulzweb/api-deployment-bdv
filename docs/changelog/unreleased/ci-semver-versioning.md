# ci/semver-versioning

- La versión pasa a `1.0.0`; `app/package.json` es su única fuente y Swagger la lee de ahí.
- El workflow `Release` rechaza una etiqueta que no coincida con `app/package.json`.
- CONTRIBUTING explica cómo elegir el número y publicar una versión.
- En producción, `deploy/init-env.sh` etiqueta las imágenes con la versión de `app/package.json`.
