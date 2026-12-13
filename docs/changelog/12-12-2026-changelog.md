# Changelog — 12/12/2026

- Versiones: el workflow `Release` se activa con una etiqueta `vX.Y.Z` sobre `main` y crea el Release con sus notas. Es una API privada, así que no se publica en GitHub Packages. Un sufijo como `-beta.1` la marca como pre-release.
- Plantillas de PR y de issues (historia y error), `CONTRIBUTING.md` y `SECURITY.md`.
- `README.md` propio del proyecto en lugar de la plantilla de NestJS.
- Documentación en una sola carpeta: `documentation/audits` y `documentation/changelog` pasan a `docs/audits` y `docs/changelog`.
- El `Quality Gate` corre también en cada push a `develop`, para que lo que entra sin PR pase por los mismos controles.
- SonarQube: el análisis pasa de SonarCloud a SonarQube Community y corre en cada push a `develop` (antes solo en `main`, donde nunca llegó a ejecutarse). El análisis ya no ejecuta las pruebas ni recibe la cobertura, y no bloquea por el Quality Gate.
