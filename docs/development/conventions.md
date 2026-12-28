# Convenciones de código

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

La fuente normativa es [`ai/instructions/AGENTS.md`](../../ai/instructions/AGENTS.md). Aquí se resume lo que se comprueba de forma automática y lo que no.

## Estructura y capas

`controller -> service -> dao`. Cada módulo de `app/src/modules/` tiene su archivo de módulo y, salvo `storage`, `mail` y `notifications`, controlador y servicio.

| Regla                                                              | Control                    |
| ------------------------------------------------------------------ | -------------------------- |
| Controladores sin DAO, Prisma ni `database/`                       | `check:structure`          |
| Servicios sin Express, `@Req` ni `@Res`                            | `check:structure`          |
| `dto/` solo tipos inferidos de Zod                                 | `check:structure`          |
| `schemas/` y `mapper/` sin Nest, servicios ni DAO                  | `check:structure`          |
| DAO sin servicios ni controladores                                 | `check:structure`          |
| Piezas transversales en `common/`; `common/` no importa `modules/` | `check:structure`          |
| Promesas sin esperar                                               | `lint`                     |
| Entradas con `z.strictObject`, sin `class-validator`               | revisión                   |
| Ruta con `@RequirePermission`, `@Can.Anyone()` o `@Public()`       | en ejecución: 403 si falta |
| Fuera de alcance responde 404                                      | revisión y pruebas         |

## Nombres e idioma

- Inglés en código, rutas, campos y mensajes; español en `docs/`, `specs/` y `ai/`.
- DAO como clase abstracta `<Entidad>Dao` con implementaciones `Prisma…` o `InMemory…`.
- Puertos como clases abstractas en `common/ports`.
- Fechas sin hora en zona de Colombia (`-05:00`): [`date.schema.ts`](../../app/src/common/schemas/date.schema.ts).
- Imports con extensión `.js` (módulos ES, `nodenext`).

## Commits y ramas

Conventional Commits con scope en kebab-case o prefijo `[US-123]`; tipos `feat fix docs style refactor perf test build ci chore revert`; encabezado de 100 caracteres como máximo, sin punto final ([`commitlint.config.mjs`](../../app/commitlint.config.mjs)). Ramas hacia `develop`: `(feat|feature|fix|refactor|docs|test|chore|ci|hotfix)/minusculas-con-guiones`.
