# Flujo de contribución

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

Documento oficial: [`.github/CONTRIBUTING.md`](../../.github/CONTRIBUTING.md).

1. Rama desde `develop` ([formato](conventions.md#commits-y-ramas)).
2. Cambios con su prueba; anotar en `docs/changelog/unreleased/<rama>.md`.
3. Ejecutar en `app/`: `typecheck`, `check:structure`, `format:check`, `lint`, `lint:eslint`, `spellcheck`, `knip`, `test`, `test:e2e`, `build`; con Docker, `test:integration`. CI ejecuta además `doctor` y compara `docs/api/openapi.json`.
4. PR a `develop` con descripción (obligatoria) y [plantilla](../../.github/pull_request_template.md).
5. Si cambia la base de datos, incluir la migración; si cambia el contrato, regenerarlo y avisar al frontend.
6. Versiones: PR de `develop` a `main` y etiqueta `vX.Y.Z`.

Fallos de seguridad: no abrir issues públicos ([`SECURITY.md`](../../.github/SECURITY.md)); el documento no indica un canal de contacto concreto.

Los enlaces a `specs/` de `CONTRIBUTING.md` y `SECURITY.md` son relativos a `.github/` y no resuelven.
