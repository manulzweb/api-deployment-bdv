# refactor/worker-folder

- El módulo y el servicio del worker pasan de la raíz de `src/` a `src/background/`. `src/worker.ts` sigue siendo el arranque: no cambian los scripts, Docker ni `node dist/worker`.
