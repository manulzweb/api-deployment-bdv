# Changelog — 12/12/2026

- Versiones: el workflow `Release` se activa con una etiqueta `vX.Y.Z` sobre `main` y crea el Release con sus notas. Es una API privada, así que no se publica en GitHub Packages. Un sufijo como `-beta.1` la marca como pre-release.
- Plantillas de PR y de issues (historia y error), `CONTRIBUTING.md` y `SECURITY.md`.
- `README.md` propio del proyecto en lugar de la plantilla de NestJS.
- Documentación en una sola carpeta: `documentation/audits` y `documentation/changelog` pasan a `docs/audits` y `docs/changelog`.
- El `Quality Gate` corre también en cada push a `develop`, para que lo que entra sin PR pase por los mismos controles.
- SonarQube: el análisis pasa de SonarCloud a SonarQube Community y corre en cada push a `develop` (antes solo en `main`, donde nunca llegó a ejecutarse). No bloquea por el Quality Gate.
- SonarQube recibe la cobertura de las pruebas unitarias: el workflow ejecuta `npm run test:cov` antes del análisis.
- Fiabilidad (SonarQube): `describeError` oculta los correos en tiempo lineal y también los que no llevan dominio completo (`root@localhost`); `stripTrailingSlashes` reemplaza una expresión regular con retroceso en la recuperación de contraseña; `Number.parseInt` en la configuración. Pruebas nuevas.
