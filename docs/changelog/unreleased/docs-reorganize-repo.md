# docs/reorganize-repo

- Una sola fuente de verdad por historia: se borran `docs/hu-01`, `hu-02`, `hu-03`, `hu-05`, `hu-06` y `hu-24`. Lo que seguía vigente y no estaba en los specs pasa a `specs/features/<funcionalidad>/`; el contrato, la plantilla y la seguridad de la carga masiva de HU-06 quedan en `specs/features/beneficiaries/import.md`.
- `docs/` ordenado por tipo: `diseno-funcional/` (Markdown y PDF, ahora versionado), `guides/` (reglas de la base de datos), `audits/` (con un índice en `README.md`) y `changelog/`.
- Las auditorías del 14-12 (estado del MVP y HU frente al diseño funcional) se versionan marcadas como históricas.
- Changelog por rama: cada PR añade `docs/changelog/unreleased/<rama>.md`, así dos ramas ya no editan el mismo archivo. Los changelogs diarios anteriores pasan a `docs/changelog/history/`.
- Documentos para IA en `ai/`: `ai/AGENTS.md` (reglas, antes en la raíz) y `ai/README.md`. En la raíz queda `AGENTS.md` como puntero, porque las herramientas lo buscan ahí.
