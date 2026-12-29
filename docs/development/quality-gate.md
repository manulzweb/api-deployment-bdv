# Controles de calidad

Antes de un commit deben pasar, desde `app/`:

| Comando                   | Comprueba                       |
| ------------------------- | ------------------------------- |
| `npm run typecheck`       | Tipos                           |
| `npm run check:structure` | Capas controller, service y DAO |
| `npm run format:check`    | Prettier                        |
| `npm run lint`            | oxlint                          |
| `npm run lint:eslint`     | ESLint                          |
| `npm run spellcheck`      | Ortografía del código           |
| `npm run knip`            | Código y dependencias sin uso   |
| `npm test`                | Unitarias y de arquitectura     |
| `npm run test:e2e`        | Flujos HTTP                     |
| `npm run build`           | Compilación                     |

Con Docker, además `npm run test:integration`.

En GitHub, el flujo [`quality-gate.yml`](../../.github/workflows/quality-gate.yml) ejecuta estos controles, la cobertura y la validación del contrato. Los hooks de Husky revisan el commit y el push.
