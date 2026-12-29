# Base de datos de bdv-backend

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

PostgreSQL con Prisma 7 (`@prisma/adapter-pg` sobre `pg`). Multi-tenant por esquema: `public` compartido y un esquema `ies_*` por institución.

| Documento                                                                                          | Contenido                                                                                                              |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [data-model.md](data-model.md)                                                                     | Motor, multi-tenancy, relaciones lógicas, restricciones, triggers, vistas, índices, divergencias Prisma/SQL, seguridad |
| [entities.md](entities.md)                                                                         | Cada tabla: propósito, ciclo de vida y código que la usa                                                               |
| [data-dictionary.md](data-dictionary.md)                                                           | Todas las tablas y columnas, índices y CHECK                                                                           |
| [migrations.md](migrations.md)                                                                     | Historial, despliegue, job de inquilinos y semillas                                                                    |
| [transactions.md](transactions.md)                                                                 | Transacciones, bloqueos, idempotencia y concurrencia                                                                   |
| [Entidades principales](../architecture/diagrams/tecnico/tenants-y-datos.md#entidades-principales) | Diagrama resumido de `public` e `ies_*`                                                                                |

## Cifras

|                                   | `public`                                                           | cada `ies_*`               |
| --------------------------------- | ------------------------------------------------------------------ | -------------------------- |
| Tablas (sin `_prisma_migrations`) | 26                                                                 | 25                         |
| Columnas                          | 235                                                                | 273                        |
| Claves foráneas                   | 27                                                                 | 70 (35 apuntan a `public`) |
| Migraciones                       | 20                                                                 | 15                         |
| Vistas                            | 19 consolidadas (`public.v_*`), construidas en tiempo de migración | —                          |

## Cómo se verificó

Se leyeron las migraciones SQL, los dos `schema.prisma`, las semillas, los clientes y el script de migración. Las columnas, tipos, nulabilidad y claves del diccionario y los diagramas se generaron reproduciendo estáticamente el SQL y se contrastaron con los `schema.prisma`. El esquema resultante no se inspeccionó en un PostgreSQL en ejecución. Las pruebas de integración no las ejecutó el autor de estos documentos; según la ejecución comunicada por el coordinador (2026-12-21, mismo commit, Node 24.18.0, copia temporal), `npm run test:integration` pasó: 16 archivos, 166 pruebas. Los diagramas Mermaid no se renderizaron.
