# 13. Arquitectura objetivo

| Criterio                  | A. Mínimo    | B. Equilibrado                    | C. Profundo                                                |
| ------------------------- | ------------ | --------------------------------- | ---------------------------------------------------------- |
| Contenido                 | Entregas 1-9 | Entregas 1-16, sin mover carpetas | B más `domains/`, `infrastructure/` y contratos por módulo |
| Mantenibilidad            | Igual        | Mejor                             | Algo mejor que B, con dudas                                |
| Seguridad                 | Algo mejor   | Mejor                             | Igual que B                                                |
| Testabilidad              | Algo mejor   | Mejor                             | Igual que B                                                |
| Escalabilidad             | Mejor        | Mejor                             | Igual que B                                                |
| Experiencia de desarrollo | Igual        | Mejor                             | Peor al principio                                          |
| Trabajo con IA            | Igual        | Mejor: tipos y reglas             | Rutas documentadas que cambian                             |
| Tiempo estimado           | 57-92 h      | 128-209 h                         | 208-369 h, estimación poco firme                           |
| Riesgo de regresión       | Bajo         | Bajo-medio                        | Alto                                                       |
| Complejidad añadida       | Mínima       | Baja                              | Media                                                      |

**Elegida: B, empezando por A.** A resuelve los ocho P1; B añade tipos y comprobaciones que evitan que vuelvan. C no arregla ningún hallazgo más, y la reorganización por carpetas ya se intentó en los PR #110-#118 y se canceló.

La alternativa B se diferencia de la propuesta en el encargo en un punto: no reorganiza la infraestructura, porque no se encontró un problema que lo justifique.

## Árbol propuesto

```text
bdv-backend/
├── ai/                    reglas para asistentes
├── app/
│   ├── prisma/            esquema público y tenant/
│   ├── scripts/           migraciones por universidad (vistas solo si hace falta)
│   ├── src/
│   │   ├── common/        sin puertos de un solo uso ni código de pruebas
│   │   ├── config/
│   │   ├── database/      conversiones de transacción solo aquí
│   │   │   ├── queue/
│   │   │   └── redis/
│   │   ├── modules/       los 24 módulos actuales
│   │   │   └── <módulo>/  controller, services, rules, dao, dto, schemas, mapper
│   │   ├── worker/
│   │   ├── main.ts
│   │   └── worker.ts
│   └── test/
│       ├── architecture/  + rutas, escrituras ajenas y direcciones
│       ├── e2e/
│       ├── fakes/         + dobles que hoy están en src
│       ├── helpers/
│       └── integration/   + prueba corta de HTTP a PostgreSQL
├── deploy/                + revisión periódica de copias y worker
├── docs/
└── specs/
```

## Correspondencia

| Hoy                                                           | Propuesto                                       |
| ------------------------------------------------------------- | ----------------------------------------------- |
| `app/src/modules/*`, `common`, `config`, `database`, `worker` | Igual                                           |
| `app/src/modules/users/dao/in-memory-users.dao.ts`            | `app/test/fakes/`                               |
| `app/src/common/utils/in-memory-store.ts`                     | `app/test/fakes/`                               |
| `app/src/common/ports/promotion-risk-evaluator.ts`            | `app/src/modules/promotions/`                   |
| `app/src/common/ports/student-risk-refresher.ts`              | `app/src/modules/self-reports/`                 |
| `specs/api.md`                                                | Convenciones a `docs/api/`; el resto, a OpenAPI |
| `docs/development/contributing.md`                            | `CONTRIBUTING.md`                               |
| Todo lo demás                                                 | Igual                                           |

Ver el [diagrama objetivo](diagrams/11-target.md).
