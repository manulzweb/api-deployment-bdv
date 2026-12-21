# CI/CD y calidad

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Flujos de GitHub Actions

| Flujo                                                                    | Disparador                              | Qué hace                                                                | Falla si                                                       |
| ------------------------------------------------------------------------ | --------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------- |
| [`quality-gate.yml`](../../.github/workflows/quality-gate.yml)           | PR a `main`/`develop`, push a `develop` | `code-quality`, `tests`, `contract-build` y el agregador `Quality Gate` | algún trabajo no termina en `success`                          |
| [`commit-validation.yml`](../../.github/workflows/commit-validation.yml) | PR (también al editarlo)                | Nombre de rama, descripción no vacía, commitlint en commits y título    | formato incorrecto                                             |
| [`security.yml`](../../.github/workflows/security.yml)                   | PR, push, lunes 06:30 UTC               | Gitleaks v8.24.3; Trivy en archivos e imagen final                      | secretos, o hallazgos HIGH/CRITICAL (incluidos sin corrección) |
| [`codeql.yml`](../../.github/workflows/codeql.yml)                       | PR, push, lunes 05:30 UTC               | CodeQL `security-extended`; no sube resultados, los evalúa con `jq`     | cualquier hallazgo                                             |
| [`sonarqube.yml`](../../.github/workflows/sonarqube.yml)                 | push a `develop`                        | `test:cov` y análisis; usa `SONAR_TOKEN` y `SONAR_HOST_URL`             | el paso de Quality Gate de Sonar está comentado                |
| [`release.yml`](../../.github/workflows/release.yml)                     | etiqueta `v*.*.*`                       | Verifica SemVer y que esté en `main`; crea el Release (`GH_TOKEN`)      | etiqueta inválida o fuera de `main`                            |

### Pasos del Quality Gate

- `code-quality`: `format:check`, `lint`, `lint:eslint`, `typecheck`, `check:structure`, `doctor`, `knip`, `spellcheck`.
- `tests` (20 min): `test:cov` (unitarias y e2e), `test:integration`, `test:e2e`. Las e2e corren dos veces.
- `contract-build`: `build`, `openapi:generate`, `openapi:lint` (Spectral, falla con avisos) y `git diff --exit-code -- ../docs/openapi.json`.

`format:check` incluye `docs/`, `specs/`, `ai/` y `.github/`: la documentación debe pasar Prettier.

No existe flujo de despliegue ni publicación de imágenes. Si las protecciones de rama exigen estos controles está **Pendiente de verificación** (no está en el repositorio). Varias acciones se fijan por etiqueta (`checkout@v5`, `setup-node@v4`, `codeql-action@v4`) y otras por SHA. Trivy analiza la etapa final, no la imagen `migrate`.

## Hooks de Git (Husky)

| Hook                                        | Comando                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| [`pre-commit`](../../app/.husky/pre-commit) | `lint-staged`: ESLint y Prettier en `ts/mjs`; Prettier en `json/md/yaml` |
| [`commit-msg`](../../app/.husky/commit-msg) | `commitlint`                                                             |
| [`pre-push`](../../app/.husky/pre-push)     | `npm run typecheck`                                                      |

Se instalan con el script `prepare`.

## Herramientas de calidad

| Herramienta         | Configuración                                                                      | Alcance                                          |
| ------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------ |
| TypeScript estricto | [`tsconfig.json`](../../app/tsconfig.json) (`strictPropertyInitialization: false`) | todo `app/`                                      |
| oxlint con tipos    | [`.oxlintrc.json`](../../app/.oxlintrc.json)                                       | `src/`, `test/`; `no-floating-promises` es error |
| ESLint              | [`eslint.config.mjs`](../../app/eslint.config.mjs)                                 | `recommended` de typescript-eslint               |
| Prettier            | [`.prettierrc`](../../app/.prettierrc)                                             | código y documentación                           |
| cspell              | [`cspell.json`](../../app/cspell.json)                                             | `src/`, `test/` (en, es)                         |
| Knip                | [`knip.jsonc`](../../app/knip.jsonc)                                               | código y dependencias sin uso                    |
| Estructura          | [`check-structure.sh`](../../app/scripts/check-structure.sh)                       | reglas de capas                                  |
| Spectral            | [`.spectral.yaml`](../../app/.spectral.yaml)                                       | OpenAPI (`spectral:oas`)                         |
| SonarQube           | [`sonar-project.properties`](../../sonar-project.properties)                       | `app/src`, LCOV                                  |

## Gobierno del repositorio

[`CODEOWNERS`](../../.github/CODEOWNERS) cubre flujos, hooks, commitlint y paquetes; no el Dockerfile, Compose ni la configuración de seguridad. Plantillas: [PR](../../.github/pull_request_template.md), [error](../../.github/ISSUE_TEMPLATE/error.yml), [historia](../../.github/ISSUE_TEMPLATE/historia.yml); los issues en blanco están desactivados. [`release.yml`](../../.github/release.yml) agrupa las notas por etiqueta.
